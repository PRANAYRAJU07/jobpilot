from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session
from datetime import timedelta

import models
import auth
from database import get_db
from pydantic import BaseModel
import re

router = APIRouter(prefix="/api/auth", tags=["auth"])


class UserCreate(BaseModel):
    email: str
    password: str


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


class DeleteAccountRequest(BaseModel):
    password: str

@router.post("/register")
@router.post("/register/")
def register(user: UserCreate, db: Session = Depends(get_db)):
    email = user.email.strip().lower()
    if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address")
    if len(user.password or "") < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")

    db_user = db.query(models.User).filter(models.User.email == email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_password = auth.get_password_hash(user.password)
    new_user = models.User(email=email, password_hash=hashed_password)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    default_name = email.split("@")[0].replace(".", " ").title()
    profile = models.CandidateProfile(
        user_id=new_user.id,
        full_name=default_name,
        alert_email=email,
        email_alerts_enabled=True,
        whatsapp_alerts_enabled=True,
        min_match_score=60,
    )
    db.add(profile)

    pref = models.NotificationPreference(
        user_id=new_user.id,
        alert_email=email,
        email_enabled=True,
        whatsapp_enabled=True,
        min_match_score_threshold=60,
    )
    db.add(pref)
    db.commit()

    return {"message": "User created successfully"}

@router.post("/login")
@router.post("/login/")
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == form_data.username).first()
    if not user or not auth.verify_password(form_data.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    access_token_expires = timedelta(minutes=auth.ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = auth.create_access_token(
        data={"sub": str(user.id)}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}


@router.get("/me")
def get_current_user_info(
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == current_user.id).first()
    return {
        "id": str(current_user.id),
        "email": current_user.email,
        "full_name": profile.full_name if profile else current_user.email.split("@")[0],
        "created_at": current_user.created_at,
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    if not auth.verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    if len(payload.new_password or "") < 8:
        raise HTTPException(status_code=400, detail="New password must be at least 8 characters")
    if payload.current_password == payload.new_password:
        raise HTTPException(status_code=400, detail="New password must differ from current password")

    current_user.password_hash = auth.get_password_hash(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully"}


@router.delete("/account")
def delete_account(
    payload: DeleteAccountRequest,
    current_user: models.User = Depends(auth.get_current_user),
    db: Session = Depends(get_db),
):
    if not auth.verify_password(payload.password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Password verification failed")

    # Delete dependent records cleanly
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == current_user.id).first()
    apps = db.query(models.Application).filter(models.Application.user_id == current_user.id).all()
    app_ids = [a.id for a in apps]
    if app_ids:
        db.query(models.Interview).filter(models.Interview.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(models.Assessment).filter(models.Assessment.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(models.ApplicationEvent).filter(models.ApplicationEvent.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(models.ApplicationAnswer).filter(models.ApplicationAnswer.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(models.SubmissionEvidence).filter(models.SubmissionEvidence.application_id.in_(app_ids)).delete(synchronize_session=False)
        db.query(models.GeneratedResume).filter(models.GeneratedResume.application_id.in_(app_ids)).delete(synchronize_session=False)

    gmail_conns = db.query(models.GmailConnection).filter(models.GmailConnection.user_id == current_user.id).all()
    conn_ids = [c.id for c in gmail_conns]
    if conn_ids:
        db.query(models.Email).filter(models.Email.gmail_connection_id.in_(conn_ids)).delete(synchronize_session=False)
        db.query(models.GmailConnection).filter(models.GmailConnection.id.in_(conn_ids)).delete(synchronize_session=False)

    db.query(models.SavedJob).filter(models.SavedJob.user_id == current_user.id).delete(synchronize_session=False)
    db.query(models.Notification).filter(models.Notification.user_id == current_user.id).delete(synchronize_session=False)
    db.query(models.NotificationPreference).filter(models.NotificationPreference.user_id == current_user.id).delete(synchronize_session=False)
    db.query(models.PushSubscription).filter(models.PushSubscription.user_id == current_user.id).delete(synchronize_session=False)
    db.query(models.Application).filter(models.Application.user_id == current_user.id).delete(synchronize_session=False)

    if profile:
        db.query(models.CandidateClaim).filter(models.CandidateClaim.profile_id == profile.id).delete(synchronize_session=False)
        db.query(models.CandidateSkill).filter(models.CandidateSkill.profile_id == profile.id).delete(synchronize_session=False)
        db.query(models.CandidateProject).filter(models.CandidateProject.profile_id == profile.id).delete(synchronize_session=False)
        db.query(models.MasterResume).filter(models.MasterResume.profile_id == profile.id).delete(synchronize_session=False)
        db.query(models.Document).filter(models.Document.profile_id == profile.id).delete(synchronize_session=False)
        db.delete(profile)

    db.delete(current_user)
    db.commit()
    return {"message": "Account permanently deleted"}
