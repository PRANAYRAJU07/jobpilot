import uuid
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

import auth
import models
from database import get_db
from services.network_service import (
    OUTREACH_STATUSES,
    MESSAGE_FORMATS,
    MESSAGE_TONES,
    DEPARTMENTS,
    discover_public_github_employees,
    score_referral_relevance,
    compose_referral_message,
    send_outreach_email_smtp,
)

router = APIRouter(prefix="/api/network", tags=["networkpilot"])


class EmployeeCreate(BaseModel):
    company_name: str
    company_id: Optional[str] = None
    full_name: str
    job_title: Optional[str] = None
    department: Optional[str] = "Engineering"
    skills: Optional[List[str]] = []
    profile_url: Optional[str] = None
    company_profile_url: Optional[str] = None
    location: Optional[str] = None
    education: Optional[str] = None
    public_contact_email: Optional[str] = None
    profile_status: Optional[str] = "USER_PROVIDED"


class ComposeRequest(BaseModel):
    employee_id: str
    job_id: Optional[str] = None
    format_type: str = "FORMAL_REFERRAL_EMAIL"
    tone: str = "PROFESSIONAL"
    include_job_url: bool = True
    resume_id: Optional[str] = None
    action: str = "generate"  # generate | regenerate | shorten | improve
    existing_body: Optional[str] = None


class DraftSaveRequest(BaseModel):
    employee_id: str
    job_id: Optional[str] = None
    format_type: str = "FORMAL_REFERRAL_EMAIL"
    tone: str = "PROFESSIONAL"
    subject: Optional[str] = None
    body: str
    resume_id: Optional[str] = None
    include_job_url: bool = True


class OutreachCreateRequest(BaseModel):
    employee_id: str
    job_id: Optional[str] = None
    draft_id: Optional[str] = None
    status: str = "SAVED"
    channel: str = "LINKEDIN_COPY"  # SMTP | GMAIL | LINKEDIN_COPY | MANUAL
    recipient_email: Optional[str] = None
    subject: Optional[str] = None
    message_body: Optional[str] = None
    notes: Optional[str] = None
    follow_up_at: Optional[datetime] = None


class OutreachUpdateRequest(BaseModel):
    status: Optional[str] = None
    notes: Optional[str] = None
    follow_up_at: Optional[datetime] = None
    channel: Optional[str] = None
    recipient_email: Optional[str] = None
    subject: Optional[str] = None
    message_body: Optional[str] = None


class SendOutreachRequest(BaseModel):
    confirm_send: bool = False
    recipient_email: Optional[str] = None
    subject: Optional[str] = None
    body: Optional[str] = None
    resume_id: Optional[str] = None


def _get_user_context(db: Session, user_id):
    profile = db.query(models.CandidateProfile).filter_by(user_id=user_id).first()
    skills = db.query(models.CandidateSkill).filter_by(profile_id=profile.id).all() if profile else []
    projects = db.query(models.CandidateProject).filter_by(profile_id=profile.id).all() if profile else []
    return profile, skills, projects


def _serialize_employee(
    emp: models.Employee,
    profile: Optional[models.CandidateProfile],
    skills: List[models.CandidateSkill],
    target_job: Optional[models.Job] = None,
) -> Dict[str, Any]:
    rel_score, reasons = score_referral_relevance(emp, profile, skills, target_job)
    return {
        "id": str(emp.id),
        "company_id": str(emp.company_id) if emp.company_id else None,
        "company_name": emp.company_name,
        "full_name": emp.full_name,
        "photo_url": emp.photo_url,
        "job_title": emp.job_title,
        "department": emp.department,
        "skills": emp.skills or [],
        "profile_url": emp.profile_url,
        "company_profile_url": emp.company_profile_url,
        "location": emp.location,
        "education": emp.education,
        "data_source": emp.data_source,
        "source_url": emp.source_url,
        "last_verified_at": emp.last_verified_at,
        "verification_confidence": emp.verification_confidence,
        "profile_status": emp.profile_status,
        "has_verified_email": bool(emp.public_contact_email),
        "public_contact_email": emp.public_contact_email,
        "relevance_score": rel_score,
        "relevance_reasons": reasons,
        "is_user_contact": emp.user_id is not None,
    }


@router.get("/meta")
def get_network_metadata(current_user: models.User = Depends(auth.get_current_user)):
    return {
        "statuses": OUTREACH_STATUSES,
        "formats": MESSAGE_FORMATS,
        "tones": MESSAGE_TONES,
        "departments": DEPARTMENTS,
    }


@router.get("/dashboard")
def get_network_dashboard(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    profile, skills, _ = _get_user_context(db, current_user.id)
    outreaches = (
        db.query(models.ReferralOutreach)
        .filter(models.ReferralOutreach.user_id == current_user.id)
        .order_by(models.ReferralOutreach.updated_at.desc())
        .all()
    )
    drafts_count = db.query(models.ReferralDraft).filter(models.ReferralDraft.user_id == current_user.id).count()
    employees_pool = (
        db.query(models.Employee)
        .filter(or_(models.Employee.user_id.is_(None), models.Employee.user_id == current_user.id))
        .limit(60)
        .all()
    )

    by_status = {st: 0 for st in OUTREACH_STATUSES}
    now = datetime.utcnow()
    follow_ups_due = 0
    for o in outreaches:
        st = (o.status or "DRAFTED").upper()
        by_status[st] = by_status.get(st, 0) + 1
        if st == "FOLLOW_UP_DUE" or (o.follow_up_at and o.follow_up_at <= now and st not in ("CLOSED", "REFERRAL_RECEIVED")):
            follow_ups_due += 1

    ranked = sorted(
        [_serialize_employee(e, profile, skills) for e in employees_pool],
        key=lambda x: x["relevance_score"],
        reverse=True,
    )[:8]

    return {
        "stats": {
            "saved_employees": len(outreaches),
            "relevant_contacts": len(ranked),
            "drafted_messages": drafts_count,
            "messages_sent": by_status.get("SENT", 0) + by_status.get("REPLIED", 0) + by_status.get("REFERRAL_RECEIVED", 0),
            "responses_received": by_status.get("REPLIED", 0) + by_status.get("REFERRAL_RECEIVED", 0),
            "referrals_received": by_status.get("REFERRAL_RECEIVED", 0),
            "follow_ups_due": follow_ups_due,
        },
        "pipeline_counts": by_status,
        "recommended_contacts": ranked,
    }


@router.get("/employees")
def search_employees(
    company: Optional[str] = None,
    company_id: Optional[str] = None,
    q: Optional[str] = None,
    department: Optional[str] = None,
    location: Optional[str] = None,
    job_id: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    profile, skills, _ = _get_user_context(db, current_user.id)
    target_job = None
    if job_id:
        try:
            target_job = db.query(models.Job).filter_by(id=uuid.UUID(job_id)).first()
        except ValueError:
            pass

    query = db.query(models.Employee).filter(
        or_(models.Employee.user_id.is_(None), models.Employee.user_id == current_user.id)
    )
    if company_id:
        try:
            query = query.filter(models.Employee.company_id == uuid.UUID(company_id))
        except ValueError:
            pass
    if company:
        query = query.filter(models.Employee.company_name.ilike(f"%{company}%"))
    if department:
        query = query.filter(models.Employee.department.ilike(f"%{department}%"))
    if location:
        query = query.filter(models.Employee.location.ilike(f"%{location}%"))
    if q:
        query = query.filter(or_(
            models.Employee.full_name.ilike(f"%{q}%"),
            models.Employee.job_title.ilike(f"%{q}%"),
            models.Employee.company_name.ilike(f"%{q}%"),
            models.Employee.department.ilike(f"%{q}%"),
        ))

    total = query.count()
    items = query.order_by(models.Employee.last_verified_at.desc()).offset(skip).limit(limit).all()
    serialized = sorted(
        [_serialize_employee(e, profile, skills, target_job) for e in items],
        key=lambda x: x["relevance_score"],
        reverse=True,
    )
    return {"total": total, "employees": serialized}


@router.post("/employees")
def add_user_employee_contact(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    comp_id = None
    if payload.company_id:
        try:
            comp_id = uuid.UUID(payload.company_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid company_id")

    emp = models.Employee(
        user_id=current_user.id,  # Strictly isolated to creating user
        company_id=comp_id,
        company_name=payload.company_name.strip(),
        full_name=payload.full_name.strip(),
        job_title=(payload.job_title or "").strip() or None,
        department=payload.department or "Engineering",
        skills=payload.skills or [],
        profile_url=payload.profile_url,
        company_profile_url=payload.company_profile_url,
        location=payload.location,
        education=payload.education,
        data_source="USER_PROVIDED",
        source_url=payload.profile_url,
        last_verified_at=datetime.utcnow(),
        verification_confidence=0.9 if payload.profile_url else 0.75,
        profile_status=payload.profile_status or "PUBLICLY_LISTED_UNCONFIRMED",
        public_contact_email=payload.public_contact_email,
    )
    db.add(emp)
    db.commit()
    db.refresh(emp)
    profile, skills, _ = _get_user_context(db, current_user.id)
    return _serialize_employee(emp, profile, skills)


@router.post("/companies/{company_id}/discover")
def trigger_company_employee_discovery(
    company_id: str,
    limit: int = 10,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    comp = None
    try:
        comp = db.query(models.CompanyRegistry).filter_by(id=uuid.UUID(company_id)).first()
    except ValueError:
        comp = db.query(models.CompanyRegistry).filter_by(slug=company_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Company not found")

    result = discover_public_github_employees(db, comp, limit=limit)
    return result


@router.post("/compose")
def generate_referral_message(
    payload: ComposeRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    try:
        emp_id = uuid.UUID(payload.employee_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid employee_id")

    emp = db.query(models.Employee).filter(
        models.Employee.id == emp_id,
        or_(models.Employee.user_id.is_(None), models.Employee.user_id == current_user.id),
    ).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    target_job = None
    if payload.job_id:
        try:
            target_job = db.query(models.Job).filter_by(id=uuid.UUID(payload.job_id)).first()
        except ValueError:
            pass

    profile, skills, projects = _get_user_context(db, current_user.id)
    msg = compose_referral_message(
        employee=emp,
        profile=profile,
        skills=skills,
        projects=projects,
        target_job=target_job,
        format_type=payload.format_type,
        tone=payload.tone,
        include_job_url=payload.include_job_url,
        action=payload.action,
        existing_body=payload.existing_body,
    )
    return {
        "employee_id": str(emp.id),
        "employee_name": emp.full_name,
        "company_name": emp.company_name,
        "has_verified_email": bool(emp.public_contact_email),
        "recipient_email": emp.public_contact_email,
        "profile_url": emp.profile_url,
        "format_type": payload.format_type,
        "tone": payload.tone,
        **msg,
    }


@router.get("/drafts")
def list_drafts(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return (
        db.query(models.ReferralDraft)
        .filter(models.ReferralDraft.user_id == current_user.id)
        .order_by(models.ReferralDraft.updated_at.desc())
        .all()
    )


@router.post("/drafts")
def save_draft(
    payload: DraftSaveRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    emp_id = uuid.UUID(payload.employee_id)
    job_id = uuid.UUID(payload.job_id) if payload.job_id else None
    resume_id = uuid.UUID(payload.resume_id) if payload.resume_id else None

    draft = models.ReferralDraft(
        user_id=current_user.id,
        employee_id=emp_id,
        job_id=job_id,
        format_type=payload.format_type,
        tone=payload.tone,
        subject=payload.subject,
        body=payload.body,
        resume_id=resume_id,
        include_job_url=payload.include_job_url,
    )
    db.add(draft)
    db.commit()
    db.refresh(draft)
    return draft


@router.get("/outreach")
def list_outreach(
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    query = db.query(models.ReferralOutreach).filter(models.ReferralOutreach.user_id == current_user.id)
    if status:
        query = query.filter(models.ReferralOutreach.status == status.upper())
    rows = query.order_by(models.ReferralOutreach.updated_at.desc()).all()
    out = []
    for o in rows:
        events = (
            db.query(models.ReferralEvent)
            .filter_by(outreach_id=o.id)
            .order_by(models.ReferralEvent.timestamp.desc())
            .all()
        )
        out.append({
            "id": str(o.id),
            "status": o.status,
            "channel": o.channel,
            "recipient_email": o.recipient_email,
            "subject": o.subject,
            "message_body": o.message_body,
            "delivery_status": o.delivery_status,
            "notes": o.notes,
            "follow_up_at": o.follow_up_at,
            "sent_at": o.sent_at,
            "created_at": o.created_at,
            "updated_at": o.updated_at,
            "employee": {
                "id": str(o.employee.id),
                "full_name": o.employee.full_name,
                "company_name": o.employee.company_name,
                "job_title": o.employee.job_title,
                "department": o.employee.department,
                "profile_url": o.employee.profile_url,
                "public_contact_email": o.employee.public_contact_email,
                "profile_status": o.employee.profile_status,
            } if o.employee else None,
            "job": {
                "id": str(o.job.id),
                "title": o.job.title,
                "company": o.job.company,
                "apply_url": o.job.apply_url or o.job.url,
            } if o.job else None,
            "events": [
                {
                    "id": str(ev.id),
                    "previous_status": ev.previous_status,
                    "new_status": ev.new_status,
                    "note": ev.note,
                    "timestamp": ev.timestamp,
                }
                for ev in events
            ],
        })
    return {"outreaches": out}


@router.post("/outreach")
def create_outreach(
    payload: OutreachCreateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    try:
        emp_id = uuid.UUID(payload.employee_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid employee_id")

    emp = db.query(models.Employee).filter(
        models.Employee.id == emp_id,
        or_(models.Employee.user_id.is_(None), models.Employee.user_id == current_user.id),
    ).first()
    if not emp:
        raise HTTPException(status_code=404, detail="Employee not found")

    job_id = uuid.UUID(payload.job_id) if payload.job_id else None

    # Duplicate outreach guard for same user + employee + vacancy
    dup_q = db.query(models.ReferralOutreach).filter(
        models.ReferralOutreach.user_id == current_user.id,
        models.ReferralOutreach.employee_id == emp_id,
        models.ReferralOutreach.status != "CLOSED",
    )
    if job_id:
        dup_q = dup_q.filter(models.ReferralOutreach.job_id == job_id)
    else:
        dup_q = dup_q.filter(models.ReferralOutreach.job_id.is_(None))
    existing = dup_q.first()
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Outreach record already exists for {emp.full_name} ({existing.status}). Update the existing tracker item instead.",
        )

    st = payload.status.upper()
    if st not in OUTREACH_STATUSES:
        raise HTTPException(status_code=400, detail=f"Status must be one of {OUTREACH_STATUSES}")

    outreach = models.ReferralOutreach(
        user_id=current_user.id,
        employee_id=emp_id,
        job_id=job_id,
        draft_id=uuid.UUID(payload.draft_id) if payload.draft_id else None,
        status=st,
        channel=payload.channel,
        recipient_email=payload.recipient_email or emp.public_contact_email,
        subject=payload.subject,
        message_body=payload.message_body,
        notes=payload.notes,
        follow_up_at=payload.follow_up_at or (datetime.utcnow() + timedelta(days=5)),
    )
    db.add(outreach)
    db.flush()
    db.add(models.ReferralEvent(
        outreach_id=outreach.id,
        previous_status=None,
        new_status=st,
        note=f"Added to NetworkPilot CRM ({payload.channel})",
    ))
    db.commit()
    db.refresh(outreach)
    return {"id": str(outreach.id), "status": outreach.status}


@router.patch("/outreach/{outreach_id}")
def update_outreach(
    outreach_id: str,
    payload: OutreachUpdateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    outreach = db.query(models.ReferralOutreach).filter(
        models.ReferralOutreach.id == outreach_id,
        models.ReferralOutreach.user_id == current_user.id,
    ).first()
    if not outreach:
        raise HTTPException(status_code=404, detail="Outreach record not found")

    if payload.status:
        new_st = payload.status.upper()
        if new_st not in OUTREACH_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status: {new_st}")
        if new_st != outreach.status:
            db.add(models.ReferralEvent(
                outreach_id=outreach.id,
                previous_status=outreach.status,
                new_status=new_st,
                note=payload.notes or f"Stage moved to {new_st}",
            ))
            outreach.status = new_st
            if new_st == "SENT" and not outreach.sent_at:
                outreach.sent_at = datetime.utcnow()

    if payload.notes is not None:
        outreach.notes = payload.notes
    if payload.follow_up_at is not None:
        outreach.follow_up_at = payload.follow_up_at
    if payload.channel is not None:
        outreach.channel = payload.channel
    if payload.recipient_email is not None:
        outreach.recipient_email = payload.recipient_email
    if payload.subject is not None:
        outreach.subject = payload.subject
    if payload.message_body is not None:
        outreach.message_body = payload.message_body

    db.commit()
    return {"id": str(outreach.id), "status": outreach.status}


@router.post("/outreach/{outreach_id}/send")
def send_outreach_email(
    outreach_id: str,
    payload: SendOutreachRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    if not payload.confirm_send:
        raise HTTPException(
            status_code=400,
            detail="Explicit user confirmation (confirm_send=true) is required before sending an external outreach email.",
        )

    outreach = db.query(models.ReferralOutreach).filter(
        models.ReferralOutreach.id == outreach_id,
        models.ReferralOutreach.user_id == current_user.id,
    ).first()
    if not outreach:
        raise HTTPException(status_code=404, detail="Outreach record not found")

    target_email = (payload.recipient_email or outreach.recipient_email or (outreach.employee.public_contact_email if outreach.employee else "") or "").strip()
    if not target_email:
        raise HTTPException(
            status_code=400,
            detail="No verified or user-provided email address is available for this contact. Copy the message for LinkedIn instead.",
        )

    subject = payload.subject or outreach.subject or "Referral & Networking Inquiry"
    body = payload.body or outreach.message_body or ""
    if not body.strip():
        raise HTTPException(status_code=400, detail="Message body cannot be empty")

    attachment_path = None
    if payload.resume_id:
        doc = db.query(models.Document).filter(
            models.Document.id == payload.resume_id,
            models.Document.user_id == current_user.id,
        ).first()
        if doc and doc.file_path:
            attachment_path = doc.file_path

    res = send_outreach_email_smtp(
        recipient_email=target_email,
        subject=subject,
        body=body,
        reply_to_email=current_user.email,
        attachment_path=attachment_path,
    )
    outreach.recipient_email = target_email
    outreach.subject = subject
    outreach.message_body = body
    outreach.delivery_status = res.get("delivery_status")
    outreach.provider_message_id = res.get("provider_message_id")

    if res.get("sent"):
        prev = outreach.status
        outreach.status = "SENT"
        outreach.channel = "SMTP"
        outreach.sent_at = datetime.utcnow()
        db.add(models.ReferralEvent(
            outreach_id=outreach.id,
            previous_status=prev,
            new_status="SENT",
            note=f"Email delivered via SMTP to {target_email}",
        ))
    else:
        db.add(models.ReferralEvent(
            outreach_id=outreach.id,
            previous_status=outreach.status,
            new_status=outreach.status,
            note=res.get("detail") or "Email send attempted",
        ))

    db.commit()
    return {
        "sent": bool(res.get("sent")),
        "status": outreach.status,
        "delivery_status": outreach.delivery_status,
        "detail": res.get("detail"),
    }


@router.delete("/outreach/{outreach_id}")
def delete_outreach(
    outreach_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    outreach = db.query(models.ReferralOutreach).filter(
        models.ReferralOutreach.id == outreach_id,
        models.ReferralOutreach.user_id == current_user.id,
    ).first()
    if not outreach:
        raise HTTPException(status_code=404, detail="Outreach record not found")
    db.query(models.ReferralEvent).filter_by(outreach_id=outreach.id).delete(synchronize_session=False)
    db.delete(outreach)
    db.commit()
    return {"deleted": True}
