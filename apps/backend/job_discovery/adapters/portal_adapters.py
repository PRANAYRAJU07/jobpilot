import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Any, Dict, List

from job_discovery.adapters.base import AuthRequiredError, BaseAdapter, clean_html_text


def _parse_iso(dt_str: str | None) -> datetime | None:
    if not dt_str:
        return None
    try:
        return datetime.fromisoformat(str(dt_str).replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


class RemotiveAdapter(BaseAdapter):
    provider_name = "REMOTIVE"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        category = (self.external_company_id or "software-dev").strip()
        url = f"https://remotive.com/api/remote-jobs?category={category}&limit=80" if category != "all" else "https://remotive.com/api/remote-jobs?limit=100"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        jobs = (resp.json() or {}).get("jobs", [])
        out = []
        for j in jobs:
            job_url = j.get("url", "")
            out.append(
                self.normalize_record(
                    external_job_id=f"remotive_{j.get('id')}",
                    source="REMOTIVE",
                    source_type="REMOTIVE",
                    company=j.get("company_name") or "Remote Employer",
                    title=j.get("title", ""),
                    location=j.get("candidate_required_location") or "Remote",
                    url=job_url,
                    apply_url=job_url,
                    description=clean_html_text(j.get("description")),
                    employment_type=j.get("job_type"),
                    posted_at=_parse_iso(j.get("publication_date")),
                    salary_raw=j.get("salary"),
                    raw_jd=j,
                )
            )
        return out


class RemoteOKAdapter(BaseAdapter):
    provider_name = "REMOTEOK"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        resp = self.request_with_retry("GET", "https://remoteok.com/api")
        resp.raise_for_status()
        items = resp.json()
        if not isinstance(items, list):
            return []
        out = []
        for j in items:
            if not isinstance(j, dict) or not j.get("id") or not j.get("position"):
                continue
            job_url = j.get("apply_url") or j.get("url") or ""
            out.append(
                self.normalize_record(
                    external_job_id=f"rok_{j.get('id')}",
                    source="REMOTEOK",
                    source_type="REMOTEOK",
                    company=j.get("company") or "RemoteOK Employer",
                    title=j.get("position", ""),
                    location=j.get("location") or "Remote",
                    url=j.get("url") or job_url,
                    apply_url=job_url,
                    description=clean_html_text(j.get("description")),
                    posted_at=_parse_iso(j.get("date")),
                    salary_raw=(f"${j['salary_min']}-${j['salary_max']}" if j.get("salary_min") and j.get("salary_max") else None),
                    raw_jd=j,
                )
            )
        return out[:80]


class HimalayasAdapter(BaseAdapter):
    provider_name = "HIMALAYAS"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        out = []
        for offset in (0, 20):
            url = f"https://himalayas.app/jobs/api?limit=20&offset={offset}"
            resp = self.request_with_retry("GET", url)
            resp.raise_for_status()
            jobs = (resp.json() or {}).get("jobs", [])
            if not jobs:
                break
            for j in jobs:
                locs = j.get("locationRestrictions") or []
                loc_str = ", ".join(locs) if isinstance(locs, list) and locs else "Remote"
                guid = str(j.get("guid") or j.get("applicationLink") or j.get("title"))
                posted_ts = j.get("pubDate")
                posted = datetime.utcfromtimestamp(posted_ts) if isinstance(posted_ts, (int, float)) else None
                out.append(
                    self.normalize_record(
                        external_job_id=f"him_{hash(guid) & 0xFFFFFFFF}",
                        source="HIMALAYAS",
                        source_type="HIMALAYAS",
                        company=j.get("companyName") or "Himalayas Employer",
                        title=j.get("title", ""),
                        location=loc_str,
                        url=j.get("applicationLink") or "",
                        apply_url=j.get("applicationLink") or "",
                        description=clean_html_text(j.get("description") or j.get("excerpt")),
                        employment_type=j.get("employmentType"),
                        posted_at=posted,
                        salary_raw=(f"{j.get('minSalary')}-{j.get('maxSalary')} {j.get('currency','')}" if j.get("minSalary") else None),
                        raw_jd=j,
                    )
                )
        return out


class ArbeitnowAdapter(BaseAdapter):
    provider_name = "ARBEITNOW"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        resp = self.request_with_retry("GET", "https://www.arbeitnow.com/api/job-board-api")
        resp.raise_for_status()
        items = (resp.json() or {}).get("data", [])
        out = []
        for j in items[:60]:
            posted_ts = j.get("created_at")
            posted = datetime.utcfromtimestamp(posted_ts) if isinstance(posted_ts, (int, float)) else None
            out.append(
                self.normalize_record(
                    external_job_id=f"arb_{j.get('slug')}",
                    source="ARBEITNOW",
                    source_type="ARBEITNOW",
                    company=j.get("company_name") or "Employer",
                    title=j.get("title", ""),
                    location=("Remote · " if j.get("remote") else "") + (j.get("location") or ""),
                    url=j.get("url") or "",
                    apply_url=j.get("url") or "",
                    description=clean_html_text(j.get("description")),
                    employment_type=", ".join(j.get("job_types") or []) or None,
                    posted_at=posted,
                    raw_jd=j,
                )
            )
        return out


class HackerNewsAdapter(BaseAdapter):
    provider_name = "HACKER_NEWS"
    integration_method = "ALGOLIA_API"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        search_url = "https://hn.algolia.com/api/v1/search_by_date?query=Ask%20HN%3A%20Who%20is%20hiring&tags=story&hitsPerPage=5"
        resp = self.request_with_retry("GET", search_url)
        resp.raise_for_status()
        hits = (resp.json() or {}).get("hits", [])
        story_id = None
        for h in hits:
            if "who is hiring" in (h.get("title") or "").lower():
                story_id = h.get("objectID")
                break
        if not story_id:
            return []

        item_resp = self.request_with_retry("GET", f"https://hn.algolia.com/api/v1/items/{story_id}")
        item_resp.raise_for_status()
        children = (item_resp.json() or {}).get("children", [])
        out = []
        for c in children[:60]:
            text = clean_html_text(c.get("text"))
            if not text or len(text) < 25:
                continue
            first_line = text.splitlines()[0].strip()
            parts = [p.strip() for p in first_line.split("|")]
            company = parts[0][:60] if parts else "YC / HN Startup"
            role = parts[1][:90] if len(parts) > 1 else "Software / AI Engineer"
            location = parts[2][:60] if len(parts) > 2 else ("Remote" if "remote" in first_line.lower() else "Global")
            m_url = re.search(r"https?://[^\s<>)\"']+", text)
            hn_url = f"https://news.ycombinator.com/item?id={c.get('id')}"
            apply_url = m_url.group(0).rstrip(".,;)") if m_url else hn_url
            out.append(
                self.normalize_record(
                    external_job_id=f"hn_{c.get('id')}",
                    source="HACKER_NEWS",
                    source_type="HACKER_NEWS",
                    company=company,
                    title=role,
                    location=location,
                    url=hn_url,
                    apply_url=apply_url,
                    description=text,
                    posted_at=_parse_iso(c.get("created_at")),
                    raw_jd={"hn_id": c.get("id"), "story_id": story_id, "first_line": first_line},
                )
            )
        return out


class WeWorkRemotelyAdapter(BaseAdapter):
    provider_name = "WE_WORK_REMOTELY"
    integration_method = "RSS_FEED"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        resp = self.request_with_retry("GET", "https://weworkremotely.com/remote-jobs.rss")
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        out = []
        for item in root.findall(".//item")[:60]:
            full_title = (item.findtext("title") or "").strip()
            if ":" in full_title:
                company, title = [p.strip() for p in full_title.split(":", 1)]
            else:
                company, title = "WeWorkRemotely Employer", full_title
            link = (item.findtext("link") or "").strip()
            guid = (item.findtext("guid") or link).strip()
            desc = clean_html_text(item.findtext("description"))
            region = (item.findtext("region") or "Remote").strip()
            out.append(
                self.normalize_record(
                    external_job_id=f"wwr_{hash(guid) & 0xFFFFFFFF}",
                    source="WE_WORK_REMOTELY",
                    source_type="WE_WORK_REMOTELY",
                    company=company,
                    title=title,
                    location=region or "Remote",
                    url=link,
                    apply_url=link,
                    description=desc,
                    raw_jd={"guid": guid, "region": region},
                )
            )
        return out


class USAJobsAdapter(BaseAdapter):
    provider_name = "USAJOBS"
    auth_required = True
    integration_method = "AUTH_API"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        api_key = os.getenv("USAJOBS_API_KEY")
        ua_email = os.getenv("USAJOBS_USER_AGENT")
        if not api_key or not ua_email:
            raise AuthRequiredError("USAJOBS requires USAJOBS_API_KEY and USAJOBS_USER_AGENT in .env.")
        resp = self.request_with_retry(
            "GET",
            "https://data.usajobs.gov/api/search?Keyword=Software%20OR%20Data%20OR%20AI&ResultsPerPage=50",
            headers={"Authorization-Key": api_key, "User-Agent": ua_email, "Host": "data.usajobs.gov"},
        )
        resp.raise_for_status()
        items = (((resp.json() or {}).get("SearchResult") or {}).get("SearchResultItems")) or []
        out = []
        for it in items:
            d = it.get("MatchedObjectDescriptor") or {}
            out.append(
                self.normalize_record(
                    external_job_id=f"usajobs_{it.get('MatchedObjectId')}",
                    source="USAJOBS",
                    source_type="USAJOBS",
                    company=d.get("OrganizationName") or "U.S. Federal Agency",
                    title=d.get("PositionTitle", ""),
                    location=", ".join(loc.get("LocationName", "") for loc in (d.get("PositionLocation") or [])[:2]),
                    url=d.get("PositionURI") or "",
                    apply_url=(d.get("ApplyURI") or [d.get("PositionURI") or ""])[0],
                    description=(d.get("QualificationSummary") or ""),
                    posted_at=_parse_iso(d.get("PublicationStartDate")),
                    raw_jd=d,
                )
            )
        return out
