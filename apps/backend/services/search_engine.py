import re
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import func, or_, text
from sqlalchemy.orm import Session
from fastapi.encoders import jsonable_encoder

import models
from services.job_engine import ALL_KNOWN_SKILLS


INDIA_CITIES = [
    "hyderabad", "bengaluru", "bangalore", "pune", "mumbai", "delhi",
    "ncr", "chennai", "noida", "gurugram", "gurgaon", "kolkata", "ahmedabad",
    "jaipur", "kochi", "indore", "chandigarh",
]

GLOBAL_COUNTRIES = {
    "india": "India",
    "usa": "USA",
    "united states": "USA",
    "us": "USA",
    "uk": "UK",
    "united kingdom": "UK",
    "canada": "Canada",
    "germany": "Germany",
    "singapore": "Singapore",
    "europe": "Europe",
    "remote": "Remote",
}

DOMAIN_HINTS = {
    "AI_ML": [r"\bai\b", r"\bml\b", r"\bai/ml\b", r"machine learning", r"deep learning", r"\bllm\b", r"gen\s*ai", r"generative ai", r"nlp", r"computer vision", r"data science"],
    "SOFTWARE": [r"software engineer", r"\bsde\b", r"\bswe\b", r"backend", r"frontend", r"full\s*stack", r"developer", r"web dev"],
    "CLOUD": [r"devops", r"\bsre\b", r"cloud", r"kubernetes", r"platform engineer", r"infrastructure"],
    "DATA": [r"data engineer", r"analytics", r"data analyst", r"\betl\b"],
    "SECURITY": [r"security", r"cybersecurity", r"appsec", r"infosec"],
}

STOP_FILLER_RE = re.compile(
    r"\b(?:companies|hiring|jobs|roles|openings|positions|with|for|in|at|near|and|or|the|a|an|that|want|need|looking|stipend|salary|freshers?|graduates?|grad|internships?|interns?|remote|hybrid|onsite|on-site|wfh)\b",
    re.IGNORECASE,
)


def parse_natural_language_query(raw_query: str) -> Dict[str, Any]:
    """
    Converts natural-language queries such as:
      - 'AI/ML internships in Hyderabad for 2027 graduates'
      - 'Python backend developer fresher jobs in India'
      - 'Remote LLM engineering internships'
      - 'Software engineering internships with stipend'
      - 'Companies hiring freshers with Java and Spring Boot'
    into structured search filters + clean FTS terms.
    """
    q = (raw_query or "").strip()
    lower = q.lower()
    parsed: Dict[str, Any] = {
        "original_query": q,
        "fts_terms": [],
        "skills": [],
        "is_internship": None,
        "role_level": None,
        "work_mode": None,
        "country": None,
        "location_city": None,
        "grad_year": None,
        "has_salary": False,
        "domain": None,
    }
    if not q:
        return parsed

    # 1. Internship vs Fresher
    if re.search(r"\bintern(?:ships?|s)?\b", lower):
        parsed["is_internship"] = True
    if re.search(r"\bfresher(?:s)?\b|\bnew\s+grad(?:uate)?s?\b|\bentry[\s-]level\b|\bjunior\b", lower):
        parsed["role_level"] = "FRESHER"

    # 2. Graduation year (e.g., 2025, 2026, 2027, 2028)
    yr_m = re.search(r"\b(202[4-9]|2030)\b", lower)
    if yr_m:
        parsed["grad_year"] = int(yr_m.group(1))

    # 3. Work mode
    if re.search(r"\bremote\b|\bwfh\b|\bwork from home\b", lower):
        parsed["work_mode"] = "REMOTE"
    elif re.search(r"\bhybrid\b", lower):
        parsed["work_mode"] = "HYBRID"
    elif re.search(r"\bon[\s-]?site\b|\bin[\s-]?office\b", lower):
        parsed["work_mode"] = "ONSITE"

    # 4. Salary / stipend hint
    if re.search(r"\bstipend\b|\bpaid\b|\bsalary\b|\bcompensation\b", lower):
        parsed["has_salary"] = True

    # 5. City & Country
    for city in INDIA_CITIES:
        if re.search(rf"\b{re.escape(city)}\b", lower):
            parsed["location_city"] = "Bengaluru" if city == "bangalore" else city.title()
            parsed["country"] = "India"
            break

    if not parsed["country"]:
        for key, canonical in GLOBAL_COUNTRIES.items():
            if key == "remote":
                continue
            if re.search(rf"\b{re.escape(key)}\b", lower):
                parsed["country"] = canonical
                break

    # 6. Domain
    for dom, patterns in DOMAIN_HINTS.items():
        if any(re.search(pat, lower) for pat in patterns):
            parsed["domain"] = dom
            break

    # 7. Extract known skills mentioned in query
    for sk in ALL_KNOWN_SKILLS:
        sk_l = sk.lower()
        if len(sk_l) <= 2:
            if re.search(rf"(?<!\w){re.escape(sk_l)}(?!\w)", lower):
                if sk not in parsed["skills"]:
                    parsed["skills"].append(sk)
        elif re.search(rf"\b{re.escape(sk_l)}\b", lower):
            if sk not in parsed["skills"]:
                parsed["skills"].append(sk)

    # 8. Residual keywords for FTS
    cleaned = re.sub(r"\b202[4-9]\b", " ", q)
    if parsed["location_city"]:
        cleaned = re.sub(rf"\b{re.escape(parsed['location_city'])}\b", " ", cleaned, flags=re.IGNORECASE)
    if parsed["country"]:
        cleaned = re.sub(rf"\b{re.escape(parsed['country'])}\b", " ", cleaned, flags=re.IGNORECASE)
    cleaned = STOP_FILLER_RE.sub(" ", cleaned)
    tokens = [t.strip("/,- ") for t in re.split(r"[\s/]+", cleaned) if len(t.strip("/,- ")) >= 2]
    # Keep concise FTS query terms
    parsed["fts_terms"] = list(dict.fromkeys(tokens))[:8]
    return parsed


def compute_user_eligibility_badge(
    job: models.Job,
    profile: Optional[models.CandidateProfile],
    match_analysis: Optional[Dict[str, Any]] = None,
) -> Tuple[str, List[str]]:
    """
    Returns one of:
      - ELIGIBLE
      - POTENTIALLY_ELIGIBLE
      - NOT_ENOUGH_INFORMATION
      - INELIGIBLE
    along with grounded recommendation/eligibility reasons (never fabricated).
    """
    reasons: List[str] = []
    if not profile:
        return "NOT_ENOUGH_INFORMATION", ["Complete your profile or upload a resume to evaluate eligibility."]

    ma = match_analysis or (job.raw_jd or {}).get("match_analysis") or {}
    score = ma.get("relevance_score")
    matched_skills = ma.get("matched_skills") or []
    domain_suitable = ma.get("domain_suitable", True)

    # Graduation year check
    if profile.graduation_year and (job.graduation_year_min or job.graduation_year_max):
        gy = profile.graduation_year
        gmin = job.graduation_year_min or gy
        gmax = job.graduation_year_max or gy
        if gy < gmin or gy > gmax:
            reasons.append(f"Posting specifies graduation year {gmin}-{gmax}, your profile lists {gy}.")
            return "INELIGIBLE", reasons
        reasons.append(f"Matches your {gy} graduation window.")

    # Experience check (avoid recommending senior roles to freshers/students)
    exp_min = job.experience_min_years
    is_student = bool(profile.graduation_year and profile.graduation_year >= datetime.utcnow().year)
    if exp_min and exp_min >= 4 and is_student:
        reasons.append(f"Requires {exp_min}+ years experience while your profile reflects an upcoming graduate ({profile.graduation_year}).")
        return "INELIGIBLE", reasons

    if not domain_suitable:
        reasons.append("Role belongs to a different domain than your primary preferences.")
        return "INELIGIBLE", reasons

    if score is None:
        if job.is_internship and is_student:
            reasons.append("Internship aligns with student status; upload or re-match resume for skill scoring.")
            return "POTENTIALLY_ELIGIBLE", reasons
        return "NOT_ENOUGH_INFORMATION", ["Re-run AI profile match to compute compatibility against your resume."]

    if matched_skills:
        reasons.append(f"Matched {len(matched_skills)} resume skill(s): {', '.join(matched_skills[:5])}.")
    if job.work_mode == "REMOTE":
        reasons.append("Remote work mode supported.")
    elif profile.preferred_locations and job.location:
        for loc in profile.preferred_locations:
            if loc.lower() in job.location.lower():
                reasons.append(f"Located in your preferred region ({loc}).")
                break
    if job.is_internship:
        reasons.append("Early-career / internship opportunity.")

    if score >= 65 and ma.get("cross_validation_passed", True):
        return "ELIGIBLE", reasons or [f"{score}% compatibility with your profile."]
    if score >= 35:
        return "POTENTIALLY_ELIGIBLE", reasons or [f"{score}% partial skill overlap — review missing skills."]
    return "INELIGIBLE", reasons or [f"Low skill alignment ({score}%)."]


def serialize_job_v3(
    job: models.Job,
    match_obj: Optional[models.UserJobMatch],
    profile: Optional[models.CandidateProfile],
    applied_job_ids: set,
) -> Dict[str, Any]:
    d = jsonable_encoder(job)
    raw = dict(d.get("raw_jd") or {})
    ma = raw.get("match_analysis")
    if match_obj and isinstance(match_obj.match_analysis, dict):
        ma = match_obj.match_analysis
        raw["match_analysis"] = ma
        d["raw_jd"] = raw
        if match_obj.eligibility_status:
            d["status"] = "MATCHED" if match_obj.eligibility_status == "ELIGIBLE" else match_obj.eligibility_status

    badge, reasons = compute_user_eligibility_badge(job, profile, ma if isinstance(ma, dict) else None)
    d["eligibility_badge"] = badge
    d["recommendation_reasons"] = reasons
    d["is_applied"] = str(job.id) in applied_job_ids
    d["direct_apply_url"] = job.apply_url or job.url
    d["provenance"] = job.provenance or [{"source": job.source, "url": job.apply_url or job.url}]
    return d
