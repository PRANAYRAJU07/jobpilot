from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy.orm import Session
from sqlalchemy import or_, text, func
from typing import Optional, List, Dict, Any

import models
import auth
from database import get_db
from services.search_engine import parse_natural_language_query, serialize_job_v3

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


from fastapi.encoders import jsonable_encoder


class SavedSearchCreate(BaseModel):
    name: str
    query: Optional[str] = None
    filters: Optional[Dict[str, Any]] = None
    alert_enabled: Optional[bool] = False


def _overlay_user_matches(jobs, user_id, db: Session):
    if not jobs:
        return []
    job_ids = [j.id for j in jobs]
    matches = (
        db.query(models.UserJobMatch)
        .filter(models.UserJobMatch.user_id == user_id, models.UserJobMatch.job_id.in_(job_ids))
        .all()
    )
    match_map = {str(m.job_id): m for m in matches}
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == user_id).first()
    applied_rows = (
        db.query(models.Application.job_id)
        .filter(models.Application.user_id == user_id, models.Application.job_id.in_(job_ids))
        .all()
    )
    applied_ids = {str(r[0]) for r in applied_rows}
    return [serialize_job_v3(j, match_map.get(str(j.id)), profile, applied_ids) for j in jobs]


@router.get("")
@router.get("/")
def list_jobs(
    status: Optional[str] = None,
    company: Optional[str] = None,
    source: Optional[str] = None,
    q: Optional[str] = None,
    nl: bool = True,
    min_score: Optional[int] = None,
    country: Optional[str] = None,
    location_city: Optional[str] = None,
    is_internship: Optional[bool] = None,
    role_level: Optional[str] = None,
    work_mode: Optional[str] = None,
    grad_year: Optional[int] = None,
    min_salary: Optional[int] = None,
    skills: Optional[str] = None,
    eligibility: Optional[str] = None,
    domain: Optional[str] = None,
    fresh_only: Optional[bool] = None,
    genuine_only: Optional[bool] = True,
    include_expired: bool = False,
    exclude_applied: bool = False,
    exclude_excluded_companies: bool = True,
    sort_by: str = "latest",
    record_history: bool = False,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    parsed_nl = parse_natural_language_query(q) if (q and nl) else None

    effective_country = country or (parsed_nl["country"] if parsed_nl else None)
    effective_city = location_city or (parsed_nl["location_city"] if parsed_nl else None)
    effective_intern = is_internship if is_internship is not None else (parsed_nl["is_internship"] if parsed_nl else None)
    effective_role_level = role_level or (parsed_nl["role_level"] if parsed_nl else None)
    effective_work_mode = work_mode or (parsed_nl["work_mode"] if parsed_nl else None)
    effective_grad_year = grad_year or (parsed_nl["grad_year"] if parsed_nl else None)
    effective_domain = domain
    effective_has_domain_hint = parsed_nl["domain"] if parsed_nl else None

    skill_list = [s.strip() for s in (skills or "").split(",") if s.strip()]
    if parsed_nl and parsed_nl["skills"]:
        for sk in parsed_nl["skills"]:
            if sk not in skill_list:
                skill_list.append(sk)

    query = db.query(models.Job).filter(models.Job.duplicate_of_id.is_(None))

    if not include_expired:
        query = query.filter(or_(models.Job.is_expired == False, models.Job.is_expired.is_(None)))
    if genuine_only:
        query = query.filter(or_(models.Job.is_genuine == True, models.Job.is_genuine.is_(None)))
    if fresh_only:
        query = query.filter(models.Job.is_fresh == True)
    if status:
        query = query.filter(models.Job.status == status)
    if effective_domain:
        query = query.filter(models.Job.domain_category == effective_domain)
    if company:
        query = query.filter(models.Job.company.ilike(f"%{company}%"))
    if source:
        query = query.filter(models.Job.source == source)

    # Profile-level exclusions & already-applied exclusions
    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == current_user.id).first()
    if exclude_excluded_companies and profile and profile.excluded_companies:
        for exc_comp in profile.excluded_companies:
            if exc_comp:
                query = query.filter(~models.Job.company.ilike(f"%{exc_comp}%"))
    if exclude_applied:
        applied_ids = [r[0] for r in db.query(models.Application.job_id).filter(models.Application.user_id == current_user.id).all()]
        if applied_ids:
            query = query.filter(~models.Job.id.in_(applied_ids))

    # Multi-stage search: FTS (OR across parsed NL keywords) + ILIKE fallback
    if q:
        terms = (parsed_nl.get("fts_terms") or []) if parsed_nl else []
        fts_str = " OR ".join(terms) if len(terms) > 1 else (" ".join(terms) if terms else q)
        if fts_str.strip():
            domain_match_clause = []
            if effective_has_domain_hint:
                domain_match_clause.append(models.Job.domain_category == effective_has_domain_hint)
            query = query.filter(or_(
                text(
                    "to_tsvector('english', coalesce(jobs.title,'') || ' ' || coalesce(jobs.company,'') || ' ' || coalesce(jobs.description,'') || ' ' || coalesce(jobs.location,'')) @@ websearch_to_tsquery('english', :fts_q)"
                ).params(fts_q=fts_str),
                models.Job.title.ilike(f"%{q}%"),
                models.Job.company.ilike(f"%{q}%"),
                *domain_match_clause,
            ))

    if skill_list:
        skill_clauses = []
        for sk in skill_list[:6]:
            skill_clauses.append(models.Job.description.ilike(f"%{sk}%"))
            skill_clauses.append(models.Job.title.ilike(f"%{sk}%"))
        query = query.filter(or_(*skill_clauses))

    if min_score is not None:
        query = query.outerjoin(
            models.UserJobMatch,
            (models.UserJobMatch.job_id == models.Job.id) & (models.UserJobMatch.user_id == current_user.id),
        ).filter(or_(
            models.UserJobMatch.relevance_score >= min_score,
            text("NULLIF(jobs.raw_jd->'match_analysis'->>'relevance_score', '')::int >= :min_score").params(min_score=min_score),
        ))

    if effective_country:
        if effective_country.lower() == "india":
            query = query.filter(or_(
                models.Job.country == "India",
                models.Job.location.ilike("%india%"),
                models.Job.location.ilike("%hyderabad%"),
                models.Job.location.ilike("%bengaluru%"),
                models.Job.location.ilike("%bangalore%"),
                models.Job.location.ilike("%pune%"),
                models.Job.location.ilike("%mumbai%"),
                models.Job.location.ilike("%delhi%"),
                models.Job.location.ilike("%chennai%"),
                models.Job.location.ilike("%noida%"),
                models.Job.location.ilike("%gurugram%"),
                models.Job.location.ilike("%gurgaon%"),
            ))
        else:
            query = query.filter(or_(models.Job.country.ilike(f"%{effective_country}%"), models.Job.location.ilike(f"%{effective_country}%")))
    if effective_city:
        query = query.filter(or_(models.Job.city.ilike(f"%{effective_city}%"), models.Job.location.ilike(f"%{effective_city}%")))
    if effective_intern is not None:
        query = query.filter(models.Job.is_internship == effective_intern)
    if effective_role_level:
        query = query.filter(models.Job.role_level == effective_role_level)
    if effective_work_mode:
        wm = effective_work_mode.upper()
        if wm == "REMOTE":
            query = query.filter(or_(models.Job.work_mode == "REMOTE", models.Job.location.ilike("%remote%")))
        else:
            query = query.filter(models.Job.work_mode == wm)
    if effective_grad_year:
        query = query.filter(or_(
            models.Job.graduation_year_min.is_(None),
            (models.Job.graduation_year_min <= effective_grad_year) & (func.coalesce(models.Job.graduation_year_max, effective_grad_year) >= effective_grad_year),
        ))
    if min_salary is not None:
        query = query.filter(or_(models.Job.salary_max >= min_salary, models.Job.salary_min >= min_salary))
    elif parsed_nl and parsed_nl.get("has_salary"):
        query = query.filter(or_(models.Job.salary_min.isnot(None), models.Job.salary_text.isnot(None), models.Job.description.ilike("%stipend%")))
    if eligibility:
        query = query.filter(models.Job.eligibility_status == eligibility)

    total = query.count()

    if sort_by == "match":
        jobs = (
            query.outerjoin(
                models.UserJobMatch,
                (models.UserJobMatch.job_id == models.Job.id) & (models.UserJobMatch.user_id == current_user.id),
            )
            .order_by(
                func.coalesce(
                    models.UserJobMatch.relevance_score,
                    text("NULLIF(jobs.raw_jd->'match_analysis'->>'relevance_score', '')::int"),
                    0,
                ).desc(),
                models.Job.posted_at.desc().nullslast(),
            )
            .offset(skip)
            .limit(limit)
            .all()
        )
    elif sort_by == "relevance" and q:
        fts_str = " ".join(parsed_nl["fts_terms"]) if (parsed_nl and parsed_nl["fts_terms"]) else q
        jobs = (
            query.order_by(
                text(
                    "ts_rank(to_tsvector('english', coalesce(jobs.title,'') || ' ' || coalesce(jobs.company,'') || ' ' || coalesce(jobs.description,'')), websearch_to_tsquery('english', :rank_q)) DESC"
                ).params(rank_q=fts_str or q),
                models.Job.posted_at.desc().nullslast(),
            )
            .offset(skip)
            .limit(limit)
            .all()
        )
    else:
        jobs = query.order_by(models.Job.posted_at.desc().nullslast(), models.Job.created_at.desc()).offset(skip).limit(limit).all()

    if record_history and q and len(q.strip()) >= 2:
        db.add(models.SearchHistory(
            user_id=current_user.id,
            query=q.strip(),
            parsed_filters=parsed_nl,
            result_count=total,
        ))
        db.commit()

    return {
        "total": total,
        "jobs": _overlay_user_matches(jobs, current_user.id, db),
        "skip": skip,
        "limit": limit,
        "parsed_filters": parsed_nl,
    }


@router.get("/saved-searches")
def list_saved_searches(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    return (
        db.query(models.SavedSearch)
        .filter(models.SavedSearch.user_id == current_user.id)
        .order_by(models.SavedSearch.created_at.desc())
        .all()
    )


@router.post("/saved-searches")
def create_saved_search(
    payload: SavedSearchCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    item = models.SavedSearch(
        user_id=current_user.id,
        name=payload.name.strip()[:120],
        query=payload.query,
        filters=payload.filters or {},
        alert_enabled=bool(payload.alert_enabled),
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/saved-searches/{search_id}")
def delete_saved_search(
    search_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    deleted = (
        db.query(models.SavedSearch)
        .filter(models.SavedSearch.id == search_id, models.SavedSearch.user_id == current_user.id)
        .delete(synchronize_session=False)
    )
    db.commit()
    if not deleted:
        raise HTTPException(status_code=404, detail="Saved search not found")
    return {"deleted": True, "id": search_id}


@router.get("/search-history")
def list_search_history(
    limit: int = 15,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    return (
        db.query(models.SearchHistory)
        .filter(models.SearchHistory.user_id == current_user.id)
        .order_by(models.SearchHistory.created_at.desc())
        .limit(limit)
        .all()
    )


@router.delete("/search-history")
def clear_search_history(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    db.query(models.SearchHistory).filter(models.SearchHistory.user_id == current_user.id).delete(synchronize_session=False)
    db.commit()
    return {"cleared": True}


@router.get("/stats")
def get_job_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    total = db.query(models.Job).filter(or_(models.Job.is_genuine == True, models.Job.is_genuine.is_(None))).count()
    user_match_count = db.query(models.UserJobMatch).filter(models.UserJobMatch.user_id == current_user.id).count()
    if user_match_count > 0:
        matched = db.query(models.UserJobMatch).filter(
            models.UserJobMatch.user_id == current_user.id,
            models.UserJobMatch.eligibility_status == "ELIGIBLE",
        ).count()
        high_match = db.query(models.UserJobMatch).filter(
            models.UserJobMatch.user_id == current_user.id,
            models.UserJobMatch.eligibility_status == "ELIGIBLE",
            models.UserJobMatch.relevance_score >= 70,
        ).count()
    else:
        matched = db.query(models.Job).filter(models.Job.status == "MATCHED").count()
        high_match = db.execute(
            text("SELECT COUNT(*) FROM jobs WHERE status = 'MATCHED' AND NULLIF(raw_jd->'match_analysis'->>'relevance_score', '')::int >= 70")
        ).scalar()
    fresh_jobs = db.query(models.Job).filter(models.Job.is_fresh == True).count()
    total_applications = db.query(models.Application).filter(models.Application.user_id == current_user.id).count()

    india_jobs = db.query(models.Job).filter(or_(
        models.Job.country == 'India',
        models.Job.location.ilike('%india%'),
        models.Job.location.ilike('%hyderabad%'),
        models.Job.location.ilike('%bengaluru%'),
        models.Job.location.ilike('%bangalore%'),
        models.Job.location.ilike('%pune%'),
        models.Job.location.ilike('%mumbai%'),
        models.Job.location.ilike('%delhi%'),
        models.Job.location.ilike('%chennai%'),
        models.Job.location.ilike('%noida%'),
        models.Job.location.ilike('%gurugram%'),
        models.Job.location.ilike('%gurgaon%'),
    )).count()

    hyderabad_jobs = db.query(models.Job).filter(
        models.Job.location.ilike('%hyderabad%')
    ).count()

    internship_jobs = db.query(models.Job).filter(or_(
        models.Job.is_internship == True,
        models.Job.title.ilike('%intern%'),
    )).count()

    return {
        "total_jobs": total,
        "matched_jobs": matched,
        "high_match_jobs": high_match or 0,
        "fresh_jobs": fresh_jobs,
        "total_applications": total_applications,
        "india_jobs": india_jobs,
        "hyderabad_jobs": hyderabad_jobs,
        "internship_jobs": internship_jobs,
    }


@router.get("/analytics")
def get_job_analytics(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    by_source_rows = (
        db.query(models.Job.source, func.count(models.Job.id))
        .filter(or_(models.Job.is_genuine == True, models.Job.is_genuine.is_(None)))
        .group_by(models.Job.source)
        .order_by(func.count(models.Job.id).desc())
        .all()
    )
    by_domain_rows = (
        db.query(models.Job.domain_category, func.count(models.Job.id))
        .filter(models.Job.domain_category.isnot(None))
        .group_by(models.Job.domain_category)
        .order_by(func.count(models.Job.id).desc())
        .all()
    )
    user_match_count = db.query(models.UserJobMatch).filter(models.UserJobMatch.user_id == current_user.id).count()
    if user_match_count > 0:
        score_buckets = db.execute(text("""
            SELECT
                SUM(CASE WHEN relevance_score >= 80 THEN 1 ELSE 0 END) AS excellent,
                SUM(CASE WHEN relevance_score >= 70 AND relevance_score < 80 THEN 1 ELSE 0 END) AS strong,
                SUM(CASE WHEN relevance_score >= 50 AND relevance_score < 70 THEN 1 ELSE 0 END) AS moderate,
                SUM(CASE WHEN relevance_score < 50 THEN 1 ELSE 0 END) AS low
            FROM user_job_matches
            WHERE user_id = :uid
        """), {"uid": str(current_user.id)}).mappings().first()
    else:
        score_buckets = db.execute(text("""
            SELECT
                SUM(CASE WHEN s >= 80 THEN 1 ELSE 0 END) AS excellent,
                SUM(CASE WHEN s >= 70 AND s < 80 THEN 1 ELSE 0 END) AS strong,
                SUM(CASE WHEN s >= 50 AND s < 70 THEN 1 ELSE 0 END) AS moderate,
                SUM(CASE WHEN s < 50 THEN 1 ELSE 0 END) AS low
            FROM (
                SELECT NULLIF(raw_jd->'match_analysis'->>'relevance_score', '')::int AS s
                FROM jobs
                WHERE raw_jd->'match_analysis'->>'relevance_score' IS NOT NULL
            ) sub
        """)).mappings().first()

    apps = db.query(models.Application).filter(models.Application.user_id == current_user.id).all()
    stage_counts = {"PREPARING": 0, "APPLIED": 0, "SCREENING": 0, "INTERVIEW": 0, "OFFER": 0, "REJECTED": 0}
    for a in apps:
        st = (a.stage or ("APPLIED" if a.status in ("SUBMITTED", "CONFIRMED") else "PREPARING")).upper()
        stage_counts[st] = stage_counts.get(st, 0) + 1

    return {
        "by_source": [{"source": r[0] or "UNKNOWN", "count": int(r[1])} for r in by_source_rows],
        "by_domain": [{"domain": r[0] or "OTHER", "count": int(r[1])} for r in by_domain_rows[:8]],
        "score_distribution": [
            {"label": "80-100%", "count": int((score_buckets or {}).get("excellent") or 0)},
            {"label": "70-79%", "count": int((score_buckets or {}).get("strong") or 0)},
            {"label": "50-69%", "count": int((score_buckets or {}).get("moderate") or 0)},
            {"label": "<50%", "count": int((score_buckets or {}).get("low") or 0)},
        ],
        "pipeline_funnel": [{"stage": k, "count": v} for k, v in stage_counts.items()],
    }


@router.get("/saved")
def list_saved_jobs(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    saved = (
        db.query(models.SavedJob)
        .filter(models.SavedJob.user_id == current_user.id)
        .order_by(models.SavedJob.created_at.desc())
        .all()
    )
    job_ids = [str(s.job_id) for s in saved]
    jobs = [s.job for s in saved if s.job]
    return {"saved_ids": job_ids, "jobs": jobs}


@router.post("/{job_id}/save")
def save_job(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    existing = db.query(models.SavedJob).filter(
        models.SavedJob.user_id == current_user.id,
        models.SavedJob.job_id == job.id,
    ).first()
    if not existing:
        db.add(models.SavedJob(user_id=current_user.id, job_id=job.id))
        db.commit()
    return {"saved": True, "job_id": str(job.id)}


@router.delete("/{job_id}/save")
def unsave_job(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user),
):
    db.query(models.SavedJob).filter(
        models.SavedJob.user_id == current_user.id,
        models.SavedJob.job_id == job_id,
    ).delete(synchronize_session=False)
    db.commit()
    return {"saved": False, "job_id": job_id}


@router.get("/{job_id}")
def get_job(job_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return _overlay_user_matches([job], current_user.id, db)[0]


@router.get("/{job_id}/why")
def why_this_job(job_id: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    user_match = db.query(models.UserJobMatch).filter_by(user_id=current_user.id, job_id=job.id).first()
    raw = job.raw_jd or {}
    ma = (user_match.match_analysis if user_match and isinstance(user_match.match_analysis, dict) else None) or raw.get("match_analysis", {})
    return {
        "job_id": str(job.id),
        "title": job.title,
        "company": job.company,
        "apply_url": job.apply_url or job.url,
        "relevance_score": ma.get("relevance_score"),
        "domain_category": ma.get("domain_category") or job.domain_category,
        "domain_suitable": ma.get("domain_suitable", True),
        "is_genuine": ma.get("is_genuine", job.is_genuine),
        "genuineness_score": ma.get("genuineness_score", job.genuineness_score),
        "genuineness_reasons": ma.get("genuineness_reasons", []),
        "cross_validation_passed": ma.get("cross_validation_passed", False),
        "matched_requirements": ma.get("matched_requirements", []),
        "missing_requirements": ma.get("missing_requirements", []),
        "matched_skills": ma.get("matched_skills", []),
        "missing_skills": ma.get("missing_skills", []),
    }


@router.post("/{job_id}/notify")
def send_job_alert_now(
    job_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """
    Cross-validates a specific job against the current user's profile and immediately
    dispatches the direct job application link via Email and WhatsApp.
    """
    job = db.query(models.Job).filter(models.Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")

    profile = db.query(models.CandidateProfile).filter(models.CandidateProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=400, detail="Create a profile or upload your resume first")

    from services.job_engine import JobEngineService
    from services.alert_dispatcher import AlertDispatcherService

    engine = JobEngineService(db)
    reqs = engine.analyze_jd(job)
    match_data = engine.calculate_match(reqs, profile, job=job)

    dispatcher = AlertDispatcherService(db)
    dispatch_result = dispatcher.dispatch_job_match_alert(job, profile, match_data, force=True)

    return {
        "message": "Job link notification dispatched",
        "job_id": str(job.id),
        "apply_url": job.apply_url or job.url,
        "match_data": match_data,
        "dispatch_result": dispatch_result,
    }


@router.post("/search")
def trigger_manual_search(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    from workers.tasks.job_tasks import schedule_active_sources_task
    try:
        schedule_active_sources_task.delay()
        return {"message": "Fresh job discovery scan queued across all active sources", "status": "QUEUED"}
    except Exception as e:
        return {"message": f"Discovery trigger error: {e}", "status": "ERROR"}
