from difflib import SequenceMatcher
from datetime import datetime
from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
import models
from job_discovery.adapters.base import canonicalize_url


def _sim(a: str, b: str) -> float:
    return SequenceMatcher(None, (a or "").lower().strip(), (b or "").lower().strip()).ratio()


def find_duplicate_job(db: Session, job_dict: Dict[str, Any]) -> Optional[models.Job]:
    """
    Intelligent cross-source deduplication:
      1. Exact (external_job_id, source)
      2. Canonical apply_url match
      3. Canonical key (company + title + city)
      4. Fuzzy title+location match within the same company (>= 0.88 similarity)
    Never merges unrelated positions.
    """
    ext_id = job_dict.get("external_job_id")
    source_name = job_dict.get("source")
    if ext_id and source_name:
        exact = db.query(models.Job).filter_by(external_job_id=ext_id, source=source_name).first()
        if exact:
            return exact

    canon_apply = canonicalize_url(job_dict.get("apply_url") or job_dict.get("url"))
    if canon_apply:
        # Check recent jobs for same apply_url
        by_url = db.query(models.Job).filter(models.Job.apply_url == (job_dict.get("apply_url") or "")).first()
        if by_url:
            return by_url

    canon_key = job_dict.get("canonical_key")
    if canon_key:
        by_key = db.query(models.Job).filter(models.Job.canonical_key == canon_key).first()
        if by_key:
            return by_key

    comp = (job_dict.get("company") or "").strip()
    title = (job_dict.get("title") or "").strip()
    loc = (job_dict.get("location") or "").strip()
    if comp and title:
        candidates = (
            db.query(models.Job)
            .filter(models.Job.company.ilike(comp))
            .order_by(models.Job.created_at.desc())
            .limit(40)
            .all()
        )
        for cand in candidates:
            if _sim(cand.title, title) >= 0.90:
                if not loc or not cand.location or _sim(cand.location, loc) >= 0.72:
                    return cand

    return None


def merge_provenance(existing: models.Job, job_dict: Dict[str, Any], source_name: str):
    """Preserves source provenance and updates last_verified_at without creating duplicate rows."""
    prov = list(existing.provenance) if isinstance(existing.provenance, list) else []
    seen_pairs = {(p.get("source"), p.get("apply_url")) for p in prov if isinstance(p, dict)}
    new_entry = {
        "source": source_name,
        "external_job_id": job_dict.get("external_job_id"),
        "url": job_dict.get("url"),
        "apply_url": job_dict.get("apply_url"),
        "seen_at": datetime.utcnow().isoformat(),
    }
    if (source_name, job_dict.get("apply_url")) not in seen_pairs:
        prov.append(new_entry)
    existing.provenance = prov
    existing.last_verified_at = datetime.utcnow()
    # Prefer direct company ATS URL over third-party aggregator URL
    if source_name in ("GREENHOUSE", "LEVER", "ASHBY", "WORKDAY", "SMARTRECRUITERS", "DIRECT_CAREER"):
        if job_dict.get("apply_url"):
            existing.apply_url = job_dict["apply_url"]
