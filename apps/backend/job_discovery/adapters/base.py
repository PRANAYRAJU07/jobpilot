import hashlib
import html
import logging
import random
import re
import time
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
from urllib.robotparser import RobotFileParser

import httpx
from bs4 import BeautifulSoup

from job_discovery.connectors.base import DEFAULT_HEADERS, JobSourceConnector, is_job_fresh
from services import india_classifier

logger = logging.getLogger("jobpilot.adapters")

_ROBOTS_CACHE: Dict[str, tuple[float, Optional[RobotFileParser]]] = {}


class AuthRequiredError(RuntimeError):
    """Raised when a documented provider requires API credentials not configured in environment."""


class RateLimitedError(RuntimeError):
    """Raised when a provider returns HTTP 429 or explicit rate-limit throttling."""


def canonicalize_url(raw_url: Optional[str]) -> str:
    if not raw_url:
        return ""
    try:
        parsed = urlparse(raw_url.strip())
        if not parsed.scheme or not parsed.netloc:
            return raw_url.strip()
        tracking_prefixes = ("utm_", "gh_src", "gh_jid", "ref", "source", "fbclid", "gclid", "mc_")
        kept_qs = [
            (k, v)
            for k, v in parse_qsl(parsed.query, keep_blank_values=False)
            if not any(k.lower().startswith(p) for p in tracking_prefixes)
        ]
        clean_path = parsed.path.rstrip("/") or "/"
        return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), clean_path, "", urlencode(kept_qs), ""))
    except Exception:
        return raw_url.strip()


def detect_work_mode(title: str = "", location: str = "", description: str = "") -> str:
    blob = f"{title} {location} {description[:500]}".lower()
    if any(k in blob for k in ["hybrid", "days in office", "days onsite"]):
        return "HYBRID"
    if any(k in blob for k in ["remote", "work from home", "wfh", "anywhere", "distributed"]):
        return "REMOTE"
    return "ONSITE"


def extract_experience_years(text: str = "") -> tuple[Optional[int], Optional[int]]:
    if not text:
        return None, None
    t = text.lower()
    m_range = re.search(r"(\d{1,2})\s*[-–to]+\s*(\d{1,2})\s*\+?\s*years?", t)
    if m_range:
        lo, hi = int(m_range.group(1)), int(m_range.group(2))
        if 0 <= lo <= hi <= 30:
            return lo, hi
    m_single = re.search(r"(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?experience", t)
    if m_single:
        v = int(m_single.group(1))
        if 0 <= v <= 30:
            return v, None
    if any(k in t for k in ["fresher", "0-1 year", "entry level", "new grad", "graduate", "intern"]):
        return 0, 1
    return None, None


def extract_salary_fields(text: str = "", raw_comp: Optional[str] = None) -> tuple[Optional[int], Optional[int], Optional[str], Optional[str]]:
    src = f"{raw_comp or ''} {text[:800]}"
    if not src.strip():
        return None, None, None, None
    m = re.search(
        r"([₹$€£])\s?([\d,]+(?:\.\d+)?)\s*([kKmM]\b)?(?:\s*[-–to]+\s*[₹$€£]?\s?([\d,]+(?:\.\d+)?)\s*([kKmM]\b)?)?(?:\s*(LPA|per\s+year|per\s+month|/yr|/year|/mo|/month))?",
        src,
        re.IGNORECASE,
    )
    if not m:
        return None, None, None, raw_comp[:80] if raw_comp and len(raw_comp) <= 80 else None
    sym = m.group(1)
    curr_map = {"$": "USD", "₹": "INR", "€": "EUR", "£": "GBP"}
    currency = curr_map.get(sym, "USD")

    def _to_int(num_str: Optional[str], suffix: Optional[str]) -> Optional[int]:
        if not num_str:
            return None
        val = float(num_str.replace(",", ""))
        if suffix and suffix.lower() == "k" and val < 10_000:
            val *= 1000
        elif suffix and suffix.lower() == "m" and val < 100:
            val *= 1_000_000
        res = int(val)
        return res if 0 <= res <= 2_000_000_000 else None

    s_min = _to_int(m.group(2), m.group(3))
    s_max = _to_int(m.group(4), m.group(5) or m.group(3))
    return s_min, s_max, currency, m.group(0).strip()


def clean_html_text(raw_html: Optional[str]) -> str:
    if not raw_html:
        return ""
    decoded = html.unescape(raw_html)
    return BeautifulSoup(decoded, "html.parser").get_text(separator="\n", strip=True)


@dataclass
class AdapterResult:
    jobs: List[Dict[str, Any]] = field(default_factory=list)
    http_status: Optional[int] = 200
    duration_ms: int = 0
    status: str = "ACTIVE"
    error: Optional[str] = None


class BaseAdapter(JobSourceConnector):
    provider_name: str = "BASE"
    auth_required: bool = False
    integration_method: str = "REST_JSON"

    def check_robots_txt(self, target_url: str) -> bool:
        try:
            parsed = urlparse(target_url)
            origin = f"{parsed.scheme}://{parsed.netloc}"
            now = time.time()
            cached = _ROBOTS_CACHE.get(origin)
            if cached and (now - cached[0]) < 3600:
                rp = cached[1]
            else:
                rp = RobotFileParser()
                resp = self.client.get(f"{origin}/robots.txt", timeout=5.0)
                if resp.status_code == 200:
                    rp.parse(resp.text.splitlines())
                else:
                    rp = None
                _ROBOTS_CACHE[origin] = (now, rp)
            if rp is None:
                return True
            return rp.can_fetch("JobPilot-AI", target_url)
        except Exception:
            return True

    def request_with_retry(
        self,
        method: str,
        url: str,
        *,
        max_retries: int = 3,
        headers: Optional[Dict[str, str]] = None,
        json_body: Optional[Dict[str, Any]] = None,
        timeout: float = 20.0,
    ) -> httpx.Response:
        last_resp = None
        for attempt in range(max_retries):
            try:
                resp = self.client.request(
                    method,
                    url,
                    headers=headers,
                    json=json_body,
                    timeout=timeout,
                )
                last_resp = resp
                if resp.status_code == 429:
                    retry_after = resp.headers.get("Retry-After")
                    wait_s = int(retry_after) if (retry_after and retry_after.isdigit()) else (2 ** attempt) * 2 + random.uniform(0.2, 0.8)
                    if attempt < max_retries - 1:
                        time.sleep(min(wait_s, 10))
                        continue
                    raise RateLimitedError(f"HTTP 429 Too Many Requests from {url}")
                if resp.status_code >= 500 and attempt < max_retries - 1:
                    time.sleep((2 ** attempt) + 0.5)
                    continue
                return resp
            except httpx.RequestError as exc:
                if attempt < max_retries - 1:
                    time.sleep((2 ** attempt) + 0.4)
                    continue
                raise exc
        return last_resp  # type: ignore

    def normalize_record(
        self,
        *,
        external_job_id: str,
        source: str,
        source_type: str,
        company: str,
        title: str,
        location: str,
        url: str,
        apply_url: Optional[str],
        description: str,
        employment_type: Optional[str] = None,
        posted_at: Optional[datetime] = None,
        company_website: Optional[str] = None,
        salary_raw: Optional[str] = None,
        deadline: Optional[datetime] = None,
        raw_jd: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        clean_title = (title or "").strip()
        clean_company = re.sub(r"\s*Actively\s+hiring\s*$", "", (company or "").strip(), flags=re.IGNORECASE).strip()
        clean_url = canonicalize_url(apply_url or url) or (apply_url or url or "")
        loc_info = india_classifier.classify_location(location or "")
        work_mode = detect_work_mode(clean_title, location or "", description or "")
        exp_min, exp_max = extract_experience_years(f"{clean_title} {description}")
        s_min, s_max, curr, s_txt = extract_salary_fields(description or "", salary_raw)
        emp = (employment_type or "").strip() or ("INTERNSHIP" if "intern" in clean_title.lower() else "FULL_TIME")
        canonical_key = hashlib.sha256(
            f"{clean_company.lower()}::{clean_title.lower()}::{(loc_info.get('region') or location or '').lower()}".encode()
        ).hexdigest()[:24]

        return {
            "external_job_id": str(external_job_id),
            "source": source,
            "source_type": source_type,
            "company": clean_company or self.company_name,
            "company_website": company_website,
            "title": clean_title,
            "location": location or "",
            "country": loc_info.get("country"),
            "city": loc_info.get("region"),
            "work_mode": work_mode,
            "url": url or clean_url,
            "apply_url": apply_url or url or clean_url,
            "description": description or "",
            "employment_type": emp,
            "experience_min_years": exp_min,
            "experience_max_years": exp_max,
            "salary_min": s_min,
            "salary_max": s_max,
            "currency": curr,
            "salary_text": s_txt,
            "posted_at": posted_at or datetime.utcnow(),
            "last_verified_at": datetime.utcnow(),
            "application_deadline": deadline,
            "is_fresh": is_job_fresh(posted_at, max_age_hours=72),
            "canonical_key": canonical_key,
            "raw_jd": raw_jd or {},
        }

    def fetch(self) -> AdapterResult:
        t0 = time.time()
        try:
            jobs = self.discover_jobs()
            return AdapterResult(
                jobs=jobs,
                http_status=200,
                duration_ms=int((time.time() - t0) * 1000),
                status="ACTIVE",
            )
        except AuthRequiredError as e:
            return AdapterResult(
                jobs=[],
                http_status=401,
                duration_ms=int((time.time() - t0) * 1000),
                status="AUTH_REQUIRED",
                error=str(e),
            )
        except RateLimitedError as e:
            return AdapterResult(
                jobs=[],
                http_status=429,
                duration_ms=int((time.time() - t0) * 1000),
                status="RATE_LIMITED",
                error=str(e),
            )
        except httpx.HTTPStatusError as e:
            code = e.response.status_code
            st = "RATE_LIMITED" if code == 429 else "AUTH_REQUIRED" if code in (401, 403) else "UNAVAILABLE" if code == 404 else "ERROR"
            return AdapterResult(
                jobs=[],
                http_status=code,
                duration_ms=int((time.time() - t0) * 1000),
                status=st,
                error=f"HTTP {code}: {str(e)[:300]}",
            )
        except Exception as e:
            return AdapterResult(
                jobs=[],
                http_status=None,
                duration_ms=int((time.time() - t0) * 1000),
                status="ERROR",
                error=str(e)[:350],
            )
