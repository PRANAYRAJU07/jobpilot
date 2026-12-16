from fastapi import APIRouter, Depends, HTTPException, Body
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import os
import json
import redis

import models
import auth
from database import get_db

router = APIRouter(prefix="/api/applications", tags=["applications"])

VALID_STAGES = {"PREPARING", "APPLIED", "SCREENING", "INTERVIEW", "OFFER", "REJECTED"}


class ApplicationCreate(BaseModel):
    job_id: str
    auto_submit: bool = False
    confirm_submission: bool = False
    notes: Optional[str] = None
    stage: Optional[str] = "PREPARING"


class ApplicationPatch(BaseModel):
    stage: Optional[str] = None
    notes: Optional[str] = None
    reminder_at: Optional[datetime] = None


class StartApplicationBody(BaseModel):
    confirm_submission: bool = False


def _is_applications_paused() -> bool:
    try:
        r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)
        return r.get("automation:applications_paused") == b"1"
    except Exception:
        return False


def _publish_app_event(user_id: str, app_id: str, state: str, reason: str = ""):
    try:
        r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)
        payload = json.dumps({
            "event": "APPLICATION_EVENT",
            "data": {"application_id": app_id, "state": state, "reason": reason},
        })
        r.publish(f"user_events:{user_id}", payload)
        r.publish("global_events", payload)
    except Exception:
        pass


def _serialize_application(app: models.Application, db: Session) -> dict:
    job = db.query(models.Job).filter(models.Job.id == app.job_id).first()
    events_count = db.query(models.ApplicationEvent).filter(models.ApplicationEvent.application_id == app.id).count()
    evidence = db.query(models.SubmissionEvidence).filter(models.SubmissionEvidence.application_id == app.id).all()
    match_score = app.match_score
    if match_score is None and job and isinstance(job.raw_jd, dict):
        match_score = (job.raw_jd.get("match_analysis") or {}).get("relevance_score")

    stage = app.stage
    if not stage:
        if app.status in ("SUBMITTED", "CONFIRMED"):
            stage = "APPLIED"
        elif app.status == "REJECTED":
            stage = "REJECTED"
        else:
            stage = "PREPARING"

    return {
        "id": str(app.id),
        "user_id": str(app.user_id),
        "job_id": str(app.job_id),
        "status": app.status,
        "stage": stage,
        "auto_submit": bool(app.auto_submit),
        "applied_at": app.applied_at,
        "created_at": app.created_at,
        "updated_at": app.updated_at,
        "error_message": app.error_message,
        "error_type": app.error_type,
        "retry_count": app.retry_count or 0,
        "notes": app.notes,
        "reminder_at": app.reminder_at,
        "match_score": match_score,
        "events_count": events_count,
        "job": {
            "id": str(job.id),
            "title": job.title,
            "company": job.company,
            "location": job.location,
            "source": job.source,
            "apply_url": job.apply_url or job.url,
            "url": job.url,
            "employment_type": job.employment_type,
            "relevance_score": match_score,
        } if job else None,
        "evidence": [
            {
                "id": str(ev.id),
                "url": ev.url,
                "confirmation_text": ev.confirmation_text,
                "screenshot_path": ev.screenshot_path,
                "timestamp": ev.timestamp,
            }
            for ev in evidence
        ],
    }


@router.get("")
@router.get("/")
def list_applications(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    apps = (
        db.query(models.Application)
        .filter(models.Application.user_id == current_user.id)
        .order_by(models.Application.updated_at.desc())
        .all()
    )
    return [_serialize_application(a, db) for a in apps]


@router.post("")
@router.post("/")
def create_application(
    payload: ApplicationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    job = db.query(models.Job).filter(models.Job.id == payload.job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    if payload.auto_submit and not payload.confirm_submission:
        raise HTTPException(
            status_code=400,
            detail="Explicit user confirmation (confirm_submission=true) is required before enabling automated external submission.",
        )

    if payload.auto_submit and _is_applications_paused():
        raise HTTPException(
            status_code=409,
            detail="Automated applications are currently paused by the global kill switch in Settings > Automation.",
        )

    existing = (
        db.query(models.Application)
        .filter(
            models.Application.user_id == current_user.id,
            models.Application.job_id == job.id,
            models.Application.status != "CANCELLED",
        )
        .first()
    )
    if existing:
        res = _serialize_application(existing, db)
        res["already_exists"] = True
        return res

    stage = (payload.stage or "PREPARING").upper()
    if stage not in VALID_STAGES:
        raise HTTPException(status_code=400, detail=f"Invalid stage. Must be one of {sorted(VALID_STAGES)}")

    match_score = None
    if isinstance(job.raw_jd, dict):
        match_score = (job.raw_jd.get("match_analysis") or {}).get("relevance_score")

    initial_status = "APPLICATION_STARTED" if (payload.auto_submit and payload.confirm_submission) else (
        "SUBMITTED" if stage == "APPLIED" else "REVIEW_REQUIRED"
    )
    if stage == "APPLIED" and not payload.auto_submit:
        applied_at = datetime.utcnow()
    else:
        applied_at = None

    app = models.Application(
        job_id=job.id,
        user_id=current_user.id,
        status=initial_status,
        stage="APPLIED" if (payload.auto_submit and payload.confirm_submission) else stage,
        auto_submit=payload.auto_submit,
        notes=payload.notes,
        match_score=match_score,
        applied_at=applied_at,
    )
    db.add(app)
    db.flush()

    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=None,
        new_state=initial_status,
        reason="User created application" + (" (authorized auto-submit)" if payload.auto_submit else ""),
    ))
    db.commit()
    db.refresh(app)

    if payload.auto_submit and payload.confirm_submission:
        from workers.celery_app import celery_app
        celery_app.send_task("app.submission.process_application", args=[str(app.id)], queue="browser.application")

    _publish_app_event(str(current_user.id), str(app.id), initial_status, f"{job.title} at {job.company}")
    return _serialize_application(app, db)


@router.get("/{application_id}")
def get_application(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    return _serialize_application(app, db)


@router.patch("/{application_id}")
def update_application(
    application_id: str,
    patch: ApplicationPatch,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    prev_stage = app.stage or app.status
    if patch.stage is not None:
        new_stage = patch.stage.upper()
        if new_stage not in VALID_STAGES:
            raise HTTPException(status_code=400, detail=f"Invalid stage. Must be one of {sorted(VALID_STAGES)}")
        app.stage = new_stage
        if new_stage == "APPLIED" and app.status in ("PREPARING", "REVIEW_REQUIRED", "READY_TO_SUBMIT"):
            app.status = "SUBMITTED"
            app.applied_at = app.applied_at or datetime.utcnow()
        elif new_stage == "REJECTED":
            app.status = "REJECTED"
        db.add(models.ApplicationEvent(
            application_id=app.id,
            previous_state=prev_stage,
            new_state=new_stage,
            reason="Pipeline stage updated by user",
        ))
    if patch.notes is not None:
        app.notes = patch.notes
    if patch.reminder_at is not None:
        app.reminder_at = patch.reminder_at

    db.commit()
    db.refresh(app)
    _publish_app_event(str(current_user.id), str(app.id), app.stage or app.status, "Updated application details")
    return _serialize_application(app, db)


@router.post("/{application_id}/approve")
def approve_application(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    """User manually approves the application to proceed to submission."""
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    if app.status not in ("REVIEW_REQUIRED", "PREPARING", "PAUSED"):
        raise HTTPException(status_code=400, detail=f"Cannot approve application in state: {app.status}")

    prev = app.status
    app.status = "READY_TO_SUBMIT"
    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=prev,
        new_state="READY_TO_SUBMIT",
        reason="User approved application",
    ))
    db.commit()
    _publish_app_event(str(current_user.id), str(app.id), "READY_TO_SUBMIT", "Approved by user")
    return {"message": "Application approved", "status": app.status}


@router.post("/{application_id}/pause")
def pause_application(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    prev = app.status
    app.status = "PAUSED"
    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=prev,
        new_state="PAUSED",
        reason="Paused by user",
    ))
    db.commit()
    _publish_app_event(str(current_user.id), str(app.id), "PAUSED", "Paused by user")
    return {"message": "Application paused", "status": app.status}


@router.post("/{application_id}/start")
def start_application(
    application_id: str,
    body: Optional[StartApplicationBody] = Body(default=None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    confirmed = (body.confirm_submission if body else False) or app.status == "READY_TO_SUBMIT"
    if not confirmed:
        raise HTTPException(
            status_code=400,
            detail="User confirmation is required before starting automated external submission. Approve first or pass confirm_submission=true.",
        )

    if _is_applications_paused():
        raise HTTPException(
            status_code=409,
            detail="Automated applications are currently paused by the global kill switch.",
        )

    prev = app.status
    app.status = "APPLICATION_STARTED"
    app.auto_submit = True
    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=prev,
        new_state="APPLICATION_STARTED",
        reason="User authorized and started automated submission",
    ))
    db.commit()

    from workers.celery_app import celery_app
    celery_app.send_task("app.submission.process_application", args=[str(app.id)], queue="browser.application")

    _publish_app_event(str(current_user.id), str(app.id), "APPLICATION_STARTED", "Queued for browser worker")
    return {"message": "Application started", "status": app.status}


@router.post("/{application_id}/resume")
def resume_application(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    prev = app.status
    app.status = "READY_TO_SUBMIT" if prev == "PAUSED" else "RESUMED"
    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=prev,
        new_state=app.status,
        reason="Resumed by user",
    ))
    db.commit()
    _publish_app_event(str(current_user.id), str(app.id), app.status, "Resumed by user")
    return {"message": "Application resumed", "status": app.status}


@router.post("/{application_id}/cancel")
def cancel_application(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    prev = app.status
    app.status = "CANCELLED"
    db.add(models.ApplicationEvent(
        application_id=app.id,
        previous_state=prev,
        new_state="CANCELLED",
        reason="Cancelled by user",
    ))
    db.commit()
    _publish_app_event(str(current_user.id), str(app.id), "CANCELLED", "Cancelled by user")
    return {"message": "Application cancelled", "status": app.status}


@router.get("/{application_id}/events")
def get_application_events(application_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    app = db.query(models.Application).filter(models.Application.id == application_id, models.Application.user_id == current_user.id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    events = db.query(models.ApplicationEvent).filter(models.ApplicationEvent.application_id == app.id).order_by(models.ApplicationEvent.timestamp.desc()).all()
    return events
