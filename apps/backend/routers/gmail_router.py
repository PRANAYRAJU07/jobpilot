from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session
from database import get_db
import models
import auth
from encryption import encrypt_token
import os
import uuid
import datetime
import redis as redis_lib
import requests as http_requests

router = APIRouter()

SCOPES = ['https://www.googleapis.com/auth/gmail.readonly']
REDIRECT_URI = os.getenv("GMAIL_REDIRECT_URI", "http://localhost:8001/api/gmail/callback")
FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:3001")


def get_redis():
    return redis_lib.Redis(
        host=os.getenv("REDIS_HOST", "redis"),
        port=6379,
        db=1,
        decode_responses=True
    )


def get_credentials():
    client_id = os.getenv("GMAIL_CLIENT_ID")
    client_secret = os.getenv("GMAIL_CLIENT_SECRET")
    if not client_id or not client_secret:
        raise HTTPException(
            status_code=500,
            detail="Gmail OAuth credentials not configured. Set GMAIL_CLIENT_ID and GMAIL_CLIENT_SECRET."
        )
    return client_id, client_secret


@router.get("/auth-url")
def get_auth_url(current_user: models.User = Depends(auth.get_current_user)):
    """Generate the Google OAuth authorization URL (no PKCE — standard flow)."""
    client_id, _ = get_credentials()
    state = f"{current_user.id}:{uuid.uuid4()}"

    try:
        r = get_redis()
        r.setex(f"gmail_oauth_state:{state}", 600, str(current_user.id))
    except Exception:
        pass

    params = {
        "client_id": client_id,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "state": state,
    }

    base_url = "https://accounts.google.com/o/oauth2/v2/auth"
    query = "&".join(f"{k}={http_requests.utils.quote(str(v))}" for k, v in params.items())
    auth_url = f"{base_url}?{query}"

    return {"url": auth_url}


@router.get("/callback")
def oauth_callback(
    code: str = None,
    state: str = None,
    error: str = None,
    db: Session = Depends(get_db)
):
    """Handle Google OAuth redirect. Exchange code for tokens and encrypt before storing."""
    if error:
        return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error={error}")

    if not code or not state:
        return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error=missing_code_or_state")

    try:
        parts = state.split(":")
        if len(parts) < 2:
            return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error=invalid_state")
        user_id = parts[0]

        try:
            r = get_redis()
            stored_user = r.get(f"gmail_oauth_state:{state}")
            if stored_user and stored_user != str(user_id):
                return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error=state_mismatch")
            r.delete(f"gmail_oauth_state:{state}")
        except Exception:
            pass

        client_id, client_secret = get_credentials()

        token_response = http_requests.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": client_id,
                "client_secret": client_secret,
                "redirect_uri": REDIRECT_URI,
                "grant_type": "authorization_code",
            },
            timeout=10
        )

        if token_response.status_code != 200:
            err_detail = token_response.json().get("error_description", token_response.text)
            return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error={http_requests.utils.quote(err_detail[:100])}")

        tokens = token_response.json()
        access_token = tokens.get("access_token")
        refresh_token = tokens.get("refresh_token", "")

        userinfo_response = http_requests.get(
            "https://www.googleapis.com/oauth2/v2/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10
        )
        email_address = ""
        if userinfo_response.status_code == 200:
            email_address = userinfo_response.json().get("email", "")

        connection = db.query(models.GmailConnection).filter(
            models.GmailConnection.user_id == user_id
        ).first()

        now = datetime.datetime.utcnow()
        expires_in = tokens.get("expires_in", 3600)
        token_expires_at = now + datetime.timedelta(seconds=expires_in)

        enc_access = encrypt_token(access_token) if access_token else ""
        enc_refresh = encrypt_token(refresh_token) if refresh_token else ""

        if not connection:
            connection = models.GmailConnection(
                user_id=user_id,
                email_address=email_address or "unknown",
                encrypted_access_token=enc_access,
                encrypted_refresh_token=enc_refresh,
                token_expires_at=token_expires_at,
                status="CONNECTED",
            )
            db.add(connection)
        else:
            connection.email_address = email_address or connection.email_address or "unknown"
            connection.encrypted_access_token = enc_access
            if enc_refresh:
                connection.encrypted_refresh_token = enc_refresh
            connection.token_expires_at = token_expires_at
            connection.status = "CONNECTED"

        db.commit()
        try:
            from workers.gmail_tasks import sync_gmail_connection
            sync_gmail_connection.delay(str(connection.id))
        except Exception:
            pass
        return RedirectResponse(url=f"{FRONTEND_URL}/gmail?connected=true")

    except HTTPException:
        raise
    except Exception as e:
        return RedirectResponse(url=f"{FRONTEND_URL}/gmail?error={http_requests.utils.quote(str(e)[:100])}")


@router.get("/connection")
def get_gmail_connection(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    connection = db.query(models.GmailConnection).filter(
        models.GmailConnection.user_id == current_user.id
    ).first()

    if not connection or connection.status != "CONNECTED":
        return None

    return {
        "id": str(connection.id),
        "user_id": str(connection.user_id),
        "connected": True,
        "email": connection.email_address,
        "status": connection.status,
        "last_sync_at": connection.last_sync_at,
        "history_id": connection.last_history_id,
        "created_at": connection.created_at,
    }


@router.get("/status")
def get_gmail_status(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    connection = db.query(models.GmailConnection).filter(
        models.GmailConnection.user_id == current_user.id
    ).first()

    if not connection:
        return {"status": "DISCONNECTED"}

    return {
        "status": connection.status,
        "email_address": connection.email_address,
        "last_sync_at": getattr(connection, 'last_sync_at', None),
    }


@router.delete("/disconnect")
@router.post("/disconnect")
def disconnect_gmail(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    connection = db.query(models.GmailConnection).filter(
        models.GmailConnection.user_id == current_user.id
    ).first()

    if not connection:
        raise HTTPException(status_code=404, detail="No Gmail connection found")

    connection.status = "DISCONNECTED"
    connection.encrypted_access_token = ""
    connection.encrypted_refresh_token = ""
    db.commit()
    return {"message": "Gmail disconnected successfully"}


@router.post("/sync")
def sync_gmail_now(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    connection = db.query(models.GmailConnection).filter(
        models.GmailConnection.user_id == current_user.id,
        models.GmailConnection.status == "CONNECTED",
    ).first()
    if not connection:
        raise HTTPException(status_code=400, detail="Gmail is not connected. Connect your Gmail account first.")

    try:
        from services.gmail_service import GmailService
        from services.email_intelligence import EmailIntelligenceService
        gmail_service = GmailService(db, connection)
        new_messages, new_history_id = gmail_service.fetch_new_messages(limit=25)
        intel = EmailIntelligenceService(db)
        synced = 0
        for msg_data in new_messages:
            intel.classify_and_match(msg_data, connection)
            synced += 1
        if new_history_id:
            connection.last_history_id = str(new_history_id)
        connection.last_sync_at = datetime.datetime.utcnow()
        db.commit()
        return {
            "status": "SYNCED",
            "synced_count": synced,
            "last_sync_at": connection.last_sync_at,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gmail sync failed: {str(e)}")


@router.get("/emails")
def list_gmail_emails(
    classification: str = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    conn_ids = [
        c.id for c in db.query(models.GmailConnection).filter(models.GmailConnection.user_id == current_user.id).all()
    ]
    if not conn_ids:
        return []
    q = db.query(models.Email).filter(models.Email.gmail_connection_id.in_(conn_ids))
    if classification and classification != "ALL":
        q = q.filter(models.Email.classification == classification)
    emails = q.order_by(models.Email.received_at.desc()).limit(limit).all()
    return [
        {
            "id": str(e.id),
            "provider_message_id": e.provider_message_id,
            "thread_id": e.thread_id,
            "sender": e.sender,
            "sender_domain": e.sender_domain,
            "subject": e.subject,
            "snippet": e.snippet,
            "received_at": e.received_at,
            "classification": e.classification or "UNKNOWN",
            "classification_confidence": e.classification_confidence or 0.0,
            "application_id": str(e.application_id) if e.application_id else None,
            "job_id": str(e.job_id) if e.job_id else None,
            "is_read": bool(e.is_read),
        }
        for e in emails
    ]


@router.get("/interviews")
def list_interviews(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    rows = (
        db.query(models.Interview)
        .join(models.Application, models.Interview.application_id == models.Application.id)
        .filter(models.Application.user_id == current_user.id)
        .order_by(models.Interview.scheduled_at.asc().nullslast(), models.Interview.created_at.desc())
        .all()
    )
    res = []
    for iv in rows:
        job = iv.application.job if iv.application else None
        res.append({
            "id": str(iv.id),
            "application_id": str(iv.application_id),
            "title": iv.title or (f"Interview — {job.title}" if job else "Interview"),
            "company": job.company if job else None,
            "job_title": job.title if job else None,
            "scheduled_at": iv.scheduled_at,
            "timezone": iv.timezone,
            "meeting_url": iv.meeting_url,
            "platform": iv.platform,
            "interviewer": iv.interviewer,
            "status": iv.status,
            "created_at": iv.created_at,
        })
    return res


@router.patch("/interviews/{interview_id}")
def update_interview_status(
    interview_id: str,
    status: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    iv = (
        db.query(models.Interview)
        .join(models.Application, models.Interview.application_id == models.Application.id)
        .filter(models.Interview.id == interview_id, models.Application.user_id == current_user.id)
        .first()
    )
    if not iv:
        raise HTTPException(status_code=404, detail="Interview not found")
    iv.status = status.upper()
    db.commit()
    return {"id": str(iv.id), "status": iv.status}


@router.get("/assessments")
def list_assessments(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    rows = (
        db.query(models.Assessment)
        .join(models.Application, models.Assessment.application_id == models.Application.id)
        .filter(models.Application.user_id == current_user.id)
        .order_by(models.Assessment.deadline.asc().nullslast(), models.Assessment.created_at.desc())
        .all()
    )
    res = []
    for a in rows:
        job = a.application.job if a.application else None
        res.append({
            "id": str(a.id),
            "application_id": str(a.application_id),
            "company": job.company if job else None,
            "job_title": job.title if job else None,
            "platform": a.platform,
            "url": a.url,
            "deadline": a.deadline,
            "status": a.status,
            "instructions_summary": a.instructions_summary,
            "created_at": a.created_at,
        })
    return res


@router.patch("/assessments/{assessment_id}")
def update_assessment_status(
    assessment_id: str,
    status: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    a = (
        db.query(models.Assessment)
        .join(models.Application, models.Assessment.application_id == models.Application.id)
        .filter(models.Assessment.id == assessment_id, models.Application.user_id == current_user.id)
        .first()
    )
    if not a:
        raise HTTPException(status_code=404, detail="Assessment not found")
    a.status = status.upper()
    db.commit()
    return {"id": str(a.id), "status": a.status}
