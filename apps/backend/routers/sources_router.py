from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional, List
import os
import redis
import models
import auth
from database import get_db
from workers.tasks.job_tasks import run_discovery_for_source_task, schedule_active_sources_task

router = APIRouter(prefix="/api/sources", tags=["sources"])


def _get_redis():
    return redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)


class AutomationControlRequest(BaseModel):
    action: str  # stop_discovery | resume_discovery | stop_applications | resume_applications | emergency_reset


class SourceCreate(BaseModel):
    company: str
    source_type: str  # GREENHOUSE, LEVER, ASHBY, DIRECT_CAREER, LINKEDIN, INTERNSHALA, NAUKRI
    external_company_id: str
    career_url: str
    country_focus: Optional[str] = "INDIA"
    scan_interval_minutes: Optional[int] = 30
    tags: Optional[List[str]] = []


@router.get("")
@router.get("/")
def list_sources(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return db.query(models.JobSourceRegistry).order_by(models.JobSourceRegistry.company.asc()).all()


@router.post("")
@router.post("/")
def create_source(
    source_in: SourceCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    valid_types = {
        "GREENHOUSE", "LEVER", "ASHBY", "SMARTRECRUITERS", "WORKABLE", "RECRUITEE",
        "PINPOINT", "WORKDAY", "BREEZY", "PERSONIO", "BAMBOOHR", "TEAMTAILOR",
        "ICIMS", "JOBVITE", "ZOHO_RECRUIT", "ORACLE_RECRUITING", "SAP_SUCCESSFACTORS", "EIGHTFOLD",
        "REMOTIVE", "REMOTEOK", "HIMALAYAS", "ARBEITNOW", "HACKERNEWS", "WEWORKREMOTELY", "USAJOBS",
        "DIRECT_CAREER", "LINKEDIN", "INTERNSHALA", "NAUKRI", "INDEED", "WELLFOUND",
    }
    stype = source_in.source_type.upper().strip()
    if stype not in valid_types:
        raise HTTPException(status_code=400, detail=f"source_type must be one of {sorted(valid_types)}")

    new_source = models.JobSourceRegistry(
        company=source_in.company.strip(),
        source_type=stype,
        external_company_id=source_in.external_company_id.strip(),
        career_url=source_in.career_url.strip(),
        country_focus=source_in.country_focus or "INDIA",
        scan_interval_minutes=source_in.scan_interval_minutes or 30,
        tags=source_in.tags or [],
        enabled=True,
        status="ACTIVE",
    )
    db.add(new_source)
    db.commit()
    db.refresh(new_source)
    return new_source


@router.post("/scan-all")
def trigger_scan_all(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    sources = db.query(models.JobSourceRegistry).filter_by(enabled=True).all()
    queued = 0
    for src in sources:
        try:
            run_discovery_for_source_task.delay(str(src.id))
            queued += 1
        except Exception:
            pass
    return {"message": f"Queued discovery scan for {queued} active sources", "queued_count": queued}


@router.get("/health-summary")
def get_sources_health_summary(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    sources = db.query(models.JobSourceRegistry).all()
    counts = {
        "ACTIVE": 0,
        "DEGRADED": 0,
        "UNAVAILABLE": 0,
        "AUTH_REQUIRED": 0,
        "RATE_LIMITED": 0,
        "DISABLED": 0,
        "PAUSED": 0,
        "ERROR": 0,
    }
    total_jobs_found = 0
    categories = {}
    for s in sources:
        st = (s.status or "ACTIVE").upper()
        if not s.enabled:
            counts["DISABLED" if st == "DISABLED" else "PAUSED"] += 1
        elif st in counts:
            counts[st] += 1
        else:
            counts["UNAVAILABLE"] += 1
        total_jobs_found += (s.jobs_found or 0)
        cat = s.category or "ATS_BOARD"
        categories[cat] = categories.get(cat, 0) + 1
    return {
        "total": len(sources),
        "counts": counts,
        "categories": categories,
        "total_jobs_found": total_jobs_found,
    }


@router.get("/{source_id}/health-logs")
def get_source_health_logs(
    source_id: str,
    limit: int = 20,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    source = db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    logs = (
        db.query(models.SourceHealthLog)
        .filter_by(source_id=source.id)
        .order_by(models.SourceHealthLog.scanned_at.desc())
        .limit(limit)
        .all()
    )
    error_rate = round((source.error_count or 0) / max(source.total_scans or 1, 1) * 100, 1)
    return {
        "source_id": str(source.id),
        "company": source.company,
        "status": source.status,
        "total_scans": source.total_scans or 0,
        "error_count": source.error_count or 0,
        "error_rate_pct": error_rate,
        "avg_duration_ms": source.avg_duration_ms,
        "last_http_status": source.last_http_status,
        "next_scan_at": source.next_scan_at,
        "logs": logs,
    }


@router.get("/automation-status")
def get_automation_status(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    discovery_paused = False
    applications_paused = False
    try:
        r = _get_redis()
        discovery_paused = r.get("automation:discovery_paused") == b"1"
        applications_paused = r.get("automation:applications_paused") == b"1"
    except Exception:
        pass
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == current_user.id).first()
    return {
        "discovery_paused": discovery_paused,
        "applications_paused": applications_paused,
        "user_auto_apply_enabled": bool(profile.auto_apply_enabled) if profile else False,
        "daily_application_limit": (profile.daily_application_limit or 10) if profile else 10,
    }


@router.post("/automation-control")
def control_automation(
    payload: AutomationControlRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    action = payload.action.lower().strip()
    try:
        r = _get_redis()
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"Redis unavailable: {e}")

    if action == "stop_discovery":
        r.set("automation:discovery_paused", "1")
    elif action == "resume_discovery":
        r.delete("automation:discovery_paused")
    elif action == "stop_applications":
        r.set("automation:applications_paused", "1")
    elif action == "resume_applications":
        r.delete("automation:applications_paused")
    elif action == "emergency_reset":
        r.set("automation:discovery_paused", "1")
        r.set("automation:applications_paused", "1")
        in_flight = (
            db.query(models.Application)
            .filter(
                models.Application.user_id == current_user.id,
                models.Application.status.in_(["APPLICATION_STARTED", "SUBMITTING", "READY_TO_SUBMIT"]),
            )
            .all()
        )
        for app in in_flight:
            prev = app.status
            app.status = "PAUSED"
            db.add(models.ApplicationEvent(
                application_id=app.id,
                previous_state=prev,
                new_state="PAUSED",
                reason="Emergency reset triggered by user",
            ))
        db.commit()
    else:
        raise HTTPException(status_code=400, detail=f"Unknown automation action: {payload.action}")

    return get_automation_status(db=db, current_user=current_user)


@router.post("/{source_id}/scan")
def trigger_scan(source_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    source = db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")

    run_discovery_for_source_task.delay(str(source.id), force=True)
    return {"message": "Scan queued", "source_id": str(source.id)}


@router.post("/{source_id}/toggle")
def toggle_source(source_id: str, enabled: bool, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    source = db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")

    source.enabled = enabled
    if enabled and source.status in ("UNSUPPORTED", "PAUSED", "UNAVAILABLE"):
        source.status = "ACTIVE"
        source.last_error = None
    elif not enabled:
        source.status = "PAUSED"
    db.commit()
    return {"message": f"Source enabled set to {enabled}", "enabled": enabled}


@router.delete("/{source_id}")
def delete_source(source_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    source = db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
    if not source:
        raise HTTPException(status_code=404, detail="Source not found")
    db.delete(source)
    db.commit()
    return {"status": "DELETED", "source_id": source_id}
