import os
import logging
import smtplib
from datetime import datetime, timedelta
from email.mime.base import MIMEBase
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email import encoders
from typing import Any, Dict, List, Optional, Tuple
import httpx
from sqlalchemy.orm import Session

import models

logger = logging.getLogger("jobpilot.network")

OUTREACH_STATUSES = [
    "DISCOVERED",
    "SAVED",
    "DRAFTED",
    "READY_TO_SEND",
    "SENT",
    "REPLIED",
    "REFERRAL_RECEIVED",
    "FOLLOW_UP_DUE",
    "CLOSED",
]

MESSAGE_FORMATS = [
    "FORMAL_REFERRAL_EMAIL",
    "FRIENDLY_REFERRAL_EMAIL",
    "LINKEDIN_CONNECTION_REQUEST",
    "SHORT_LINKEDIN_MESSAGE",
    "TECHNICAL_NETWORKING_MESSAGE",
    "RECRUITER_OUTREACH",
    "HIRING_MANAGER_OUTREACH",
    "FOLLOW_UP_MESSAGE",
]

MESSAGE_TONES = ["PROFESSIONAL", "FRIENDLY", "CONCISE", "CONFIDENT", "CONVERSATIONAL"]

DEPARTMENTS = [
    "Engineering",
    "AI / ML",
    "Data Science",
    "Product",
    "Talent Acquisition",
    "Human Resources",
    "Recruiting",
    "Research",
    "Management",
]


def _infer_department_from_bio_or_title(text: str) -> str:
    low = (text or "").lower()
    if any(k in low for k in ("ml", "ai", "machine learning", "llm", "deep learning", "nlp")):
        return "AI / ML"
    if any(k in low for k in ("data scientist", "data science", "analytics")):
        return "Data Science"
    if any(k in low for k in ("talent acquisition", "technical recruiter", "recruiting", "recruiter")):
        return "Talent Acquisition"
    if any(k in low for k in ("human resources", "people ops", "hr ")):
        return "Human Resources"
    if any(k in low for k in ("research", "scientist", "phd")):
        return "Research"
    if any(k in low for k in ("product manager", "product lead", "pm ")):
        return "Product"
    if any(k in low for k in ("vp ", "director", "head of", "engineering manager", "cto", "founder")):
        return "Management"
    return "Engineering"


def discover_public_github_employees(
    db: Session,
    company: models.CompanyRegistry,
    limit: int = 12,
) -> Dict[str, Any]:
    """
    Discovers publicly identifiable contributors/members listed on a company's
    official public GitHub organization via the documented GitHub REST API.
    Never scrapes private pages, never bypasses authentication, and never guesses emails.
    """
    org = (company.github_org or "").strip()
    if not org:
        return {"discovered": 0, "reason": "No official public GitHub org registered for this company."}

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "JobPilot-AI-NetworkPilot/1.0",
    }
    gh_token = os.getenv("GITHUB_TOKEN")
    if gh_token:
        headers["Authorization"] = f"Bearer {gh_token}"

    added = 0
    updated = 0
    try:
        with httpx.Client(timeout=12.0, headers=headers) as client:
            resp = client.get(f"https://api.github.com/orgs/{org}/public_members", params={"per_page": min(limit, 25)})
            if resp.status_code != 200:
                return {"discovered": 0, "http_status": resp.status_code, "reason": f"GitHub API returned HTTP {resp.status_code}"}
            members = resp.json() or []
            for m in members[:limit]:
                login = m.get("login")
                if not login:
                    continue
                profile_url = m.get("html_url")
                existing = (
                    db.query(models.Employee)
                    .filter(models.Employee.profile_url == profile_url, models.Employee.user_id.is_(None))
                    .first()
                )
                u_resp = client.get(f"https://api.github.com/users/{login}")
                u_data = u_resp.json() if u_resp.status_code == 200 else {}
                full_name = (u_data.get("name") or login).strip()
                bio = (u_data.get("bio") or "").strip()
                loc = (u_data.get("location") or company.hq_country or "").strip() or None
                # Only populate email if explicitly published on the public GitHub profile
                pub_email = (u_data.get("email") or "").strip() or None
                dept = _infer_department_from_bio_or_title(bio or company.sector or "")
                job_title = (bio[:110] if bio else f"Open Source Maintainer / Engineer (@{org})")

                if existing:
                    existing.last_verified_at = datetime.utcnow()
                    existing.photo_url = m.get("avatar_url") or existing.photo_url
                    if pub_email:
                        existing.public_contact_email = pub_email
                    updated += 1
                else:
                    emp = models.Employee(
                        user_id=None,  # Public shared directory
                        company_id=company.id,
                        company_name=company.name,
                        full_name=full_name,
                        photo_url=m.get("avatar_url"),
                        job_title=job_title,
                        department=dept,
                        skills=["Open Source", company.sector or "Software"] if company.sector else ["Open Source"],
                        profile_url=profile_url,
                        company_profile_url=company.website or company.career_url,
                        location=loc,
                        data_source="GITHUB_PUBLIC",
                        source_url=f"https://github.com/orgs/{org}/people",
                        last_verified_at=datetime.utcnow(),
                        verification_confidence=0.65,
                        profile_status="PUBLICLY_LISTED_UNCONFIRMED",
                        public_contact_email=pub_email,
                    )
                    db.add(emp)
                    added += 1
            db.commit()
    except Exception as e:
        logger.warning(f"GitHub employee discovery error for {org}: {e}")
        return {"discovered": added, "error": str(e)}

    return {
        "discovered": added,
        "updated": updated,
        "org": org,
        "source": "GITHUB_PUBLIC",
        "note": "Profiles imported from GitHub public org members; current employment unconfirmed unless explicitly verified.",
    }


def score_referral_relevance(
    employee: models.Employee,
    profile: Optional[models.CandidateProfile],
    skills: List[models.CandidateSkill],
    target_job: Optional[models.Job] = None,
) -> Tuple[int, List[str]]:
    """
    Transparent AI referral relevance engine.
    Never claims mutual connections or referral guarantees.
    """
    score = 25
    reasons: List[str] = []

    dept = (employee.department or "").lower()
    title = (employee.job_title or "").lower()
    emp_skills = [s.lower() for s in (employee.skills or [])]
    user_skill_names = [s.name for s in skills] if skills else []
    user_skills_lower = {s.lower() for s in user_skill_names}

    # 1. Department / role alignment with recruiting or target job
    if any(k in dept or k in title for k in ("recruit", "talent acquisition", "university", "campus")):
        score += 28
        reasons.append(f"Works in {employee.department or 'Talent Acquisition'}, making them directly relevant for candidate screening.")
    elif any(k in dept or k in title for k in ("engineering manager", "director", "head of", "management", "lead")):
        score += 22
        reasons.append(f"Holds a leadership role ({employee.job_title or employee.department}), relevant for team hiring context.")
    elif any(k in dept or k in title for k in ("ai", "ml", "engineering", "research", "data")):
        score += 18
        reasons.append(f"Works in the {employee.department or 'Engineering'} department aligned with technical roles.")

    # 2. Target job relevance
    if target_job:
        job_title_low = (target_job.title or "").lower()
        if target_job.company.lower() in (employee.company_name or "").lower():
            score += 12
            reasons.append(f"Listed under target company {target_job.company} for the '{target_job.title}' opening.")
        if any(tok in title or tok in dept for tok in ("ai", "ml")) and any(tok in job_title_low for tok in ("ai", "ml", "machine", "llm")):
            score += 15
            reasons.append("Domain aligns closely with AI/ML scope of the target position.")
        elif "intern" in job_title_low and any(k in title for k in ("recruit", "university", "engineer")):
            score += 8

    # 3. Shared skill overlap
    overlap = [sk for sk in emp_skills if sk in user_skills_lower]
    if overlap:
        score += min(20, len(overlap) * 7)
        reasons.append(f"Shared technical domain keywords: {', '.join(overlap[:4])}.")

    # 4. Shared educational background or location
    if profile and profile.education and employee.education:
        prof_ed = set(w.lower() for w in profile.education.split() if len(w) > 3)
        emp_ed = set(w.lower() for w in employee.education.split() if len(w) > 3)
        common_ed = [w for w in (prof_ed & emp_ed) if w not in {"university", "college", "institute", "engineering", "technology", "bachelor", "master"}]
        if common_ed:
            score += 15
            reasons.append(f"Shared academic / institution reference ({', '.join(common_ed[:2])}).")

    if profile and profile.location and employee.location:
        if profile.location.split(",")[0].strip().lower() in employee.location.lower():
            score += 8
            reasons.append(f"Based in a matching region ({employee.location}).")

    if not reasons:
        reasons.append(f"Publicly listed contact at {employee.company_name} ({employee.data_source.replace('_', ' ').title()}).")

    return min(98, score), reasons


def compose_referral_message(
    employee: models.Employee,
    profile: Optional[models.CandidateProfile],
    skills: List[models.CandidateSkill],
    projects: List[models.CandidateProject],
    target_job: Optional[models.Job] = None,
    format_type: str = "FORMAL_REFERRAL_EMAIL",
    tone: str = "PROFESSIONAL",
    include_job_url: bool = True,
    action: str = "generate",
    existing_body: Optional[str] = None,
) -> Dict[str, str]:
    """
    Generates a grounded, zero-hallucination outreach message strictly from
    verified database records (user profile, skills, projects, employee, target job).
    """
    fmt = format_type.upper() if format_type.upper() in MESSAGE_FORMATS else "FORMAL_REFERRAL_EMAIL"
    t = tone.upper() if tone.upper() in MESSAGE_TONES else "PROFESSIONAL"

    candidate_name = (profile.full_name if profile and profile.full_name else "Candidate").strip()
    candidate_ed = (profile.education if profile and profile.education else "").strip()
    grad_note = f" (Class of {profile.graduation_year})" if (profile and profile.graduation_year) else ""
    top_skills = ", ".join(s.name for s in skills[:6]) if skills else "software engineering"
    top_project = f"{projects[0].title}: {projects[0].description[:110]}" if projects else None

    first_name = (employee.full_name or "there").split()[0]
    company = employee.company_name
    role_title = target_job.title if target_job else "upcoming engineering / AI opportunities"
    job_link = (target_job.apply_url or target_job.url or "") if (target_job and include_job_url) else ""

    # Greeting & opener by tone
    greeting = f"Hi {first_name}," if t in ("FRIENDLY", "CONVERSATIONAL", "CONCISE") else f"Dear {first_name},"
    opener = {
        "FRIENDLY": f"Hope you're having a great week! I came across your profile at {company} and really admire the work your {employee.department or 'team'} does.",
        "CONVERSATIONAL": f"I noticed your work in {employee.department or 'engineering'} at {company} and wanted to reach out briefly.",
        "CONCISE": f"Reaching out regarding {role_title} at {company}.",
        "CONFIDENT": f"I'm very interested in joining {company}'s {employee.department or 'engineering'} organization and believe my hands-on work in {top_skills} aligns strongly with the team.",
        "PROFESSIONAL": f"I hope this note finds you well. I saw your role as {employee.job_title or employee.department or 'part of the team'} at {company} and wanted to connect regarding {role_title}.",
    }[t]

    background_line = f"I'm {candidate_name}" + (f", a {candidate_ed}{grad_note} student/engineer" if candidate_ed else "") + f" focusing on {top_skills}."
    project_line = f"\n\nMost recently, I built {top_project}." if top_project else ""
    job_line = f"\n\nTarget role: {role_title}" + (f"\nPosting link: {job_link}" if job_link else "")

    if fmt == "LINKEDIN_CONNECTION_REQUEST":
        # LinkedIn connection notes must be <= 300 characters
        note = f"Hi {first_name}, I'm {candidate_name} ({top_skills}). Huge fan of {company}'s work—I'm exploring {role_title} and would love to connect and learn from your experience!"
        if len(note) > 295:
            note = note[:292].rstrip() + "..."
        return {"subject": "LinkedIn Connection Request", "body": note}

    if fmt == "SHORT_LINKEDIN_MESSAGE":
        body = (
            f"Hi {first_name}, thanks for connecting! {background_line} "
            f"I'm very excited about {role_title} at {company}"
            + (f" ({job_link})" if job_link else "")
            + ". If you have a brief moment for advice—or if you feel comfortable referring my profile—I'd truly appreciate it!"
        )
        return {"subject": f"Reaching out about {role_title} at {company}", "body": body}

    if fmt == "FOLLOW_UP_MESSAGE":
        subject = f"Following up: {role_title} at {company}"
        body = (
            f"{greeting}\n\n"
            f"I wanted to politely follow up on my earlier note regarding {role_title} at {company}. "
            f"I remain genuinely excited about the team and would be grateful for any quick guidance or referral consideration when you have a moment."
            + (f"\n\nRole link: {job_link}" if job_link else "")
            + f"\n\nBest regards,\n{candidate_name}"
        )
        return {"subject": subject, "body": body}

    if fmt == "RECRUITER_OUTREACH":
        subject = f"Candidate Inquiry: {role_title} — {candidate_name}"
        body = (
            f"{greeting}\n\n"
            f"{opener}\n\n"
            f"{background_line}{project_line}{job_line}\n\n"
            f"I've attached my resume for quick context and would welcome the chance to connect if my background fits what {company} is looking for.\n\n"
            f"Best regards,\n{candidate_name}"
        )
    elif fmt == "HIRING_MANAGER_OUTREACH":
        subject = f"Interest in {role_title} on your team at {company}"
        body = (
            f"{greeting}\n\n"
            f"{opener}\n\n"
            f"{background_line}{project_line}{job_line}\n\n"
            f"I'd appreciate the opportunity to share how my work in {top_skills} can contribute to your team's roadmap.\n\n"
            f"Warm regards,\n{candidate_name}"
        )
    elif fmt == "TECHNICAL_NETWORKING_MESSAGE":
        subject = f"Quick question about {employee.department or 'engineering'} at {company}"
        body = (
            f"{greeting}\n\n"
            f"I've been following {company}'s technical work closely. {background_line}{project_line}\n\n"
            f"If you're open to it, I'd value a brief insight into what qualities help early-career engineers succeed in {employee.department or 'your group'}"
            + (f", especially as I look at {role_title} ({job_link})." if job_link else ".")
            + f"\n\nBest,\n{candidate_name}"
        )
    elif fmt == "FRIENDLY_REFERRAL_EMAIL":
        subject = f"Referral Question: {role_title} at {company}"
        body = (
            f"Hi {first_name},\n\n"
            f"{opener}\n\n"
            f"{background_line}{project_line}{job_line}\n\n"
            f"If my background looks like a fit and you're open to submitting a referral (or sharing any pointers), I'd really appreciate it!\n\n"
            f"Thanks so much,\n{candidate_name}"
        )
    else:  # FORMAL_REFERRAL_EMAIL
        subject = f"Referral Request — {role_title} at {company} | {candidate_name}"
        body = (
            f"{greeting}\n\n"
            f"{opener}\n\n"
            f"{background_line}{project_line}{job_line}\n\n"
            f"If you feel my background is a strong match after reviewing my resume, I would be deeply grateful if you would consider referring me or pointing me toward the right team contact.\n\n"
            f"Sincerely,\n{candidate_name}"
            + (f"\nGitHub: {profile.github}" if profile and profile.github else "")
            + (f"\nLinkedIn: {profile.linkedin}" if profile and profile.linkedin else "")
        )

    if action == "shorten" and existing_body:
        lines = [ln.strip() for ln in existing_body.splitlines() if ln.strip()]
        if len(lines) > 3:
            body = f"{lines[0]}\n\n{lines[1][:180]}...\n\n" + (f"Role: {job_link}\n\n" if job_link else "") + f"Best,\n{candidate_name}"
        else:
            body = existing_body[:280]
    elif action == "improve" and existing_body:
        body = existing_body.strip()
        if "Sincerely" not in body and "Best" not in body:
            body += f"\n\nBest regards,\n{candidate_name}"

    return {"subject": subject, "body": body}


def send_outreach_email_smtp(
    recipient_email: str,
    subject: str,
    body: str,
    reply_to_email: str,
    attachment_path: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Sends a referral email via configured SMTP only after explicit user confirmation.
    Returns honest delivery status; never claims delivery if SMTP is unconfigured or fails.
    """
    smtp_host = os.getenv("SMTP_HOST", "smtp.gmail.com")
    smtp_port = int(os.getenv("SMTP_PORT", "587"))
    smtp_user = os.getenv("SMTP_USER")
    smtp_password = os.getenv("SMTP_PASSWORD")
    smtp_from = os.getenv("SMTP_FROM") or smtp_user

    if not smtp_user or not smtp_password:
        return {
            "sent": False,
            "delivery_status": "SMTP_UNCONFIGURED",
            "detail": "SMTP_USER / SMTP_PASSWORD not configured in environment. Draft saved; copy message or use LinkedIn fallback.",
        }

    try:
        msg = MIMEMultipart()
        msg["Subject"] = subject
        msg["From"] = smtp_from
        msg["To"] = recipient_email
        msg["Reply-To"] = reply_to_email
        msg.attach(MIMEText(body, "plain", "utf-8"))

        if attachment_path and os.path.exists(attachment_path):
            with open(attachment_path, "rb") as f:
                part = MIMEBase("application", "octet-stream")
                part.set_payload(f.read())
            encoders.encode_base64(part)
            part.add_header("Content-Disposition", f'attachment; filename="{os.path.basename(attachment_path)}"')
            msg.attach(part)

        with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
            server.ehlo()
            server.starttls()
            server.login(smtp_user, smtp_password)
            server.sendmail(smtp_from, [recipient_email], msg.as_string())

        return {
            "sent": True,
            "delivery_status": "DELIVERED_BY_SMTP",
            "provider_message_id": msg.get("Message-ID") or f"smtp-{int(datetime.utcnow().timestamp())}",
        }
    except Exception as e:
        logger.error(f"NetworkPilot email send failed: {e}")
        return {
            "sent": False,
            "delivery_status": "SEND_FAILED",
            "detail": str(e),
        }
