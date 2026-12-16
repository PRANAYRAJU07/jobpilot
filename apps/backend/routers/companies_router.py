import re
import uuid
from typing import Optional
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session

import auth
import models
from database import get_db

router = APIRouter(prefix="/api/companies", tags=["companies"])

ATS_URL_PATTERNS = [
    ("GREENHOUSE", r"boards(?:-api)?\.greenhouse\.io/(?:v1/boards/)?([a-zA-Z0-9_-]+)"),
    ("GREENHOUSE", r"job-boards\.greenhouse\.io/([a-zA-Z0-9_-]+)"),
    ("LEVER", r"jobs\.lever\.co/([a-zA-Z0-9_-]+)"),
    ("ASHBY", r"jobs\.ashbyhq\.com/([a-zA-Z0-9_-]+)"),
    ("SMARTRECRUITERS", r"jobs\.smartrecruiters\.com/([a-zA-Z0-9_-]+)"),
    ("WORKABLE", r"apply\.workable\.com/([a-zA-Z0-9_-]+)"),
    ("RECRUITEE", r"([a-zA-Z0-9_-]+)\.recruitee\.com"),
    ("PINPOINT", r"([a-zA-Z0-9_-]+)\.pinpointhq\.com"),
    ("BREEZY", r"([a-zA-Z0-9_-]+)\.breezy\.hr"),
    ("PERSONIO", r"([a-zA-Z0-9_-]+)\.jobs\.personio\.de"),
    ("BAMBOOHR", r"([a-zA-Z0-9_-]+)\.bamboohr\.com"),
    ("WORKDAY", r"([a-zA-Z0-9_-]+)\.(wd\d+)\.myworkdayjobs\.com/(?:en-US/)?([a-zA-Z0-9_-]+)"),
    ("TEAMTAILOR", r"([a-zA-Z0-9_-]+)\.teamtailor\.com"),
    ("ICIMS", r"careers-([a-zA-Z0-9_-]+)\.icims\.com"),
    ("JOBVITE", r"jobs\.jobvite\.com/([a-zA-Z0-9_-]+)"),
    ("EIGHTFOLD", r"([a-zA-Z0-9_-]+)\.eightfold\.ai"),
]


def _detect_ats_from_text(text: str):
    for provider, pattern in ATS_URL_PATTERNS:
        m = re.search(pattern, text, re.IGNORECASE)
        if m:
            if provider == "WORKDAY":
                tenant, wd_cluster, site = m.group(1), m.group(2), m.group(3)
                slug = f"{tenant}|{wd_cluster}|{site}"
                feed = f"https://{tenant}.{wd_cluster}.myworkdayjobs.com/wday/cxs/{tenant}/{site}/jobs"
                return provider, slug, feed
            slug = m.group(1)
            feed_map = {
                "GREENHOUSE": f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs",
                "LEVER": f"https://api.lever.co/v0/postings/{slug}?mode=json",
                "ASHBY": f"https://api.ashbyhq.com/posting-api/job-board/{slug}",
                "SMARTRECRUITERS": f"https://api.smartrecruiters.com/v1/companies/{slug}/postings",
                "WORKABLE": f"https://apply.workable.com/api/v1/widget/accounts/{slug}",
                "RECRUITEE": f"https://{slug}.recruitee.com/api/offers/",
                "PINPOINT": f"https://{slug}.pinpointhq.com/postings.json",
                "BREEZY": f"https://{slug}.breezy.hr/json",
                "PERSONIO": f"https://{slug}.jobs.personio.de/xml",
                "BAMBOOHR": f"https://{slug}.bamboohr.com/careers/list",
            }
            return provider, slug, feed_map.get(provider)
    return None, None, None


class DetectATSRequest(BaseModel):
    career_url: str


class CompanyOnboardRequest(BaseModel):
    name: str
    career_url: str
    sector: Optional[str] = "SOFTWARE"
    hq_country: Optional[str] = "Global"
    ats_provider: Optional[str] = None
    ats_slug: Optional[str] = None
    github_org: Optional[str] = None
    create_source: bool = True


@router.get("")
@router.get("/")
def list_companies(
    q: Optional[str] = None,
    sector: Optional[str] = None,
    country: Optional[str] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(60, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    query = db.query(models.CompanyRegistry)
    if q:
        query = query.filter(or_(
            models.CompanyRegistry.name.ilike(f"%{q}%"),
            models.CompanyRegistry.domain.ilike(f"%{q}%"),
            models.CompanyRegistry.sector.ilike(f"%{q}%"),
        ))
    if sector:
        query = query.filter(models.CompanyRegistry.sector == sector.upper())
    if country:
        query = query.filter(models.CompanyRegistry.hq_country.ilike(f"%{country}%"))
    if status:
        query = query.filter(models.CompanyRegistry.integration_status == status.upper())

    total = query.count()
    items = query.order_by(models.CompanyRegistry.integration_status.asc(), models.CompanyRegistry.name.asc()).offset(skip).limit(limit).all()

    out = []
    for c in items:
        open_jobs = db.query(models.Job).filter(models.Job.company.ilike(c.name)).count()
        emp_count = db.query(models.Employee).filter(models.Employee.company_name.ilike(c.name)).count()
        out.append({
            "id": str(c.id),
            "name": c.name,
            "slug": c.slug,
            "domain": c.domain,
            "website": c.website,
            "career_url": c.career_url,
            "sector": c.sector,
            "hq_country": c.hq_country,
            "ats_provider": c.ats_provider,
            "ats_slug": c.ats_slug,
            "feed_url": c.feed_url,
            "github_org": c.github_org,
            "integration_status": c.integration_status,
            "source_id": str(c.source_id) if c.source_id else None,
            "open_jobs_count": open_jobs,
            "employees_count": emp_count,
        })
    return {"total": total, "companies": out}


@router.get("/stats")
def get_company_stats(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    total = db.query(models.CompanyRegistry).count()
    active_feeds = db.query(models.CompanyRegistry).filter(models.CompanyRegistry.integration_status == "ACTIVE").count()
    return {"total_companies": total, "active_feeds": active_feeds, "career_link_only": total - active_feeds}


@router.post("/detect-ats")
def detect_ats_provider(payload: DetectATSRequest, current_user: models.User = Depends(auth.get_current_user)):
    url = payload.career_url.strip()
    if not url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Career URL must start with http:// or https://")

    provider, slug, feed = _detect_ats_from_text(url)
    json_ld_detected = False
    http_status = None

    if not provider:
        try:
            with httpx.Client(timeout=10.0, follow_redirects=True, headers={"User-Agent": "JobPilot-AI/3.0"}) as client:
                resp = client.get(url)
                http_status = resp.status_code
                if resp.status_code == 200:
                    provider, slug, feed = _detect_ats_from_text(resp.text[:250000])
                    if not provider and '"JobPosting"' in resp.text:
                        json_ld_detected = True
                        provider = "DIRECT_CAREER"
                        feed = url
        except Exception:
            pass

    recommended_method = (
        "WORKDAY_CXS" if provider == "WORKDAY"
        else "XML_FEED" if provider == "PERSONIO"
        else "HTML_JSONLD" if json_ld_detected
        else "REST_JSON" if provider in ("GREENHOUSE", "LEVER", "ASHBY", "SMARTRECRUITERS", "WORKABLE", "RECRUITEE", "PINPOINT", "BREEZY", "BAMBOOHR")
        else "CAREER_LINK_ONLY"
    )
    return {
        "career_url": url,
        "http_status": http_status,
        "detected_provider": provider or "CUSTOM",
        "detected_slug": slug,
        "recommended_feed_url": feed,
        "recommended_method": recommended_method,
        "supports_automated_ingestion": recommended_method in ("REST_JSON", "WORKDAY_CXS", "XML_FEED", "HTML_JSONLD"),
    }


@router.post("")
@router.post("/")
def onboard_company(
    payload: CompanyOnboardRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    name = payload.name.strip()
    curl = payload.career_url.strip()
    if not name or not curl.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="Valid company name and http(s) career URL required")

    slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    domain = urlparse(curl).netloc.lower().lstrip("www.")
    provider = (payload.ats_provider or "").upper().strip() or None
    ats_slug = (payload.ats_slug or "").strip() or None

    if not provider:
        provider, auto_slug, feed_url = _detect_ats_from_text(curl)
        ats_slug = ats_slug or auto_slug
    else:
        feed_url = curl

    source_id = None
    integration_status = "CAREER_LINK_ONLY"
    supported_ats = {"GREENHOUSE", "LEVER", "ASHBY", "SMARTRECRUITERS", "WORKABLE", "RECRUITEE", "PINPOINT", "WORKDAY", "BREEZY", "PERSONIO", "BAMBOOHR", "DIRECT_CAREER"}

    if payload.create_source and provider in supported_ats and (ats_slug or provider == "DIRECT_CAREER"):
        src = db.query(models.JobSourceRegistry).filter_by(company=name).first()
        if not src:
            src = models.JobSourceRegistry(
                company=name,
                source_type=provider,
                external_company_id=ats_slug or slug,
                career_url=feed_url or curl,
                website=f"https://{domain}",
                category="ATS_BOARD",
                integration_method="WORKDAY_CXS" if provider == "WORKDAY" else "REST_JSON",
                endpoint_url=feed_url or curl,
                country_focus=payload.hq_country or "Global",
                scan_interval_minutes=60,
                enabled=True,
                status="ACTIVE",
            )
            db.add(src)
            db.flush()
        source_id = src.id
        integration_status = "ACTIVE"

    comp = db.query(models.CompanyRegistry).filter_by(name=name).first()
    if comp:
        comp.career_url = curl
        comp.ats_provider = provider or comp.ats_provider
        comp.ats_slug = ats_slug or comp.ats_slug
        comp.feed_url = feed_url or comp.feed_url
        comp.github_org = payload.github_org or comp.github_org
        comp.source_id = source_id or comp.source_id
        comp.integration_status = integration_status if source_id else comp.integration_status
    else:
        comp = models.CompanyRegistry(
            name=name,
            slug=slug,
            domain=domain,
            website=f"https://{domain}",
            career_url=curl,
            sector=(payload.sector or "SOFTWARE").upper(),
            hq_country=payload.hq_country or "Global",
            ats_provider=provider,
            ats_slug=ats_slug,
            feed_url=feed_url,
            github_org=payload.github_org,
            integration_status=integration_status,
            source_id=source_id,
        )
        db.add(comp)

    db.commit()
    db.refresh(comp)
    return {
        "id": str(comp.id),
        "name": comp.name,
        "slug": comp.slug,
        "integration_status": comp.integration_status,
        "ats_provider": comp.ats_provider,
        "source_id": str(comp.source_id) if comp.source_id else None,
    }


@router.get("/{company_id}")
def get_company_detail(
    company_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    comp = None
    try:
        uid = uuid.UUID(company_id)
        comp = db.query(models.CompanyRegistry).filter(models.CompanyRegistry.id == uid).first()
    except ValueError:
        comp = db.query(models.CompanyRegistry).filter(models.CompanyRegistry.slug == company_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Company not found")

    open_jobs = (
        db.query(models.Job)
        .filter(models.Job.company.ilike(comp.name), or_(models.Job.is_expired == False, models.Job.is_expired.is_(None)))
        .order_by(models.Job.posted_at.desc().nullslast())
        .limit(40)
        .all()
    )
    employees = (
        db.query(models.Employee)
        .filter(
            models.Employee.company_name.ilike(comp.name),
            or_(models.Employee.user_id.is_(None), models.Employee.user_id == current_user.id),
        )
        .limit(50)
        .all()
    )
    source = db.query(models.JobSourceRegistry).filter_by(id=comp.source_id).first() if comp.source_id else None

    return {
        "company": {
            "id": str(comp.id),
            "name": comp.name,
            "slug": comp.slug,
            "domain": comp.domain,
            "website": comp.website,
            "career_url": comp.career_url,
            "sector": comp.sector,
            "hq_country": comp.hq_country,
            "ats_provider": comp.ats_provider,
            "ats_slug": comp.ats_slug,
            "feed_url": comp.feed_url,
            "github_org": comp.github_org,
            "integration_status": comp.integration_status,
            "source_status": source.status if source else None,
            "last_scan_at": source.last_scan_at if source else None,
        },
        "open_jobs": open_jobs,
        "employees_count": len(employees),
        "insights": {
            "total_open_positions": len(open_jobs),
            "internship_count": sum(1 for j in open_jobs if j.is_internship),
            "remote_count": sum(1 for j in open_jobs if (j.work_mode or "").upper() == "REMOTE"),
            "india_count": sum(1 for j in open_jobs if (j.country or "").lower() == "india" or "india" in (j.location or "").lower()),
        },
    }
