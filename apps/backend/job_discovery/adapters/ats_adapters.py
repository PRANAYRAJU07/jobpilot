import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Any, Dict, List
from urllib.parse import urljoin

from job_discovery.adapters.base import AuthRequiredError, BaseAdapter, clean_html_text


def _parse_iso(dt_str: str | None) -> datetime | None:
    if not dt_str:
        return None
    try:
        return datetime.fromisoformat(str(dt_str).replace("Z", "+00:00")).replace(tzinfo=None)
    except Exception:
        return None


class GreenhouseAdapter(BaseAdapter):
    provider_name = "GREENHOUSE"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        url = f"https://boards-api.greenhouse.io/v1/boards/{self.external_company_id}/jobs?content=true"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        data = resp.json()
        out = []
        for job in data.get("jobs", []):
            title = job.get("title", "")
            direct_url = job.get("absolute_url", "")
            out.append(
                self.normalize_record(
                    external_job_id=str(job.get("id")),
                    source="GREENHOUSE",
                    source_type="GREENHOUSE",
                    company=self.company_name,
                    title=title,
                    location=(job.get("location") or {}).get("name", ""),
                    url=direct_url,
                    apply_url=direct_url,
                    description=clean_html_text(job.get("content")),
                    posted_at=_parse_iso(job.get("updated_at") or job.get("first_published")),
                    raw_jd=job,
                )
            )
        return out


class LeverAdapter(BaseAdapter):
    provider_name = "LEVER"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        url = f"https://api.lever.co/v0/postings/{self.external_company_id}?mode=json"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        items = resp.json()
        if not isinstance(items, list):
            return []
        out = []
        for job in items:
            ms = job.get("createdAt")
            posted = datetime.utcfromtimestamp(ms / 1000.0) if ms else None
            hosted = job.get("hostedUrl", "")
            cats = job.get("categories") or {}
            loc = cats.get("location") or (cats.get("allLocations")[0] if isinstance(cats.get("allLocations"), list) and cats.get("allLocations") else "")
            lists_txt = "\n".join(f"{l.get('text','')}: {l.get('content','')}" for l in (job.get("lists") or []) if isinstance(l, dict))
            desc = "\n".join(p for p in [job.get("descriptionPlain") or clean_html_text(job.get("description")), lists_txt, job.get("additionalPlain")] if p)
            out.append(
                self.normalize_record(
                    external_job_id=str(job.get("id")),
                    source="LEVER",
                    source_type="LEVER",
                    company=self.company_name,
                    title=job.get("text", ""),
                    location=loc,
                    url=hosted,
                    apply_url=job.get("applyUrl") or hosted,
                    description=desc,
                    employment_type=cats.get("commitment"),
                    posted_at=posted,
                    raw_jd=job,
                )
            )
        return out


class AshbyAdapter(BaseAdapter):
    provider_name = "ASHBY"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        url = f"https://api.ashbyhq.com/posting-api/job-board/{self.external_company_id}?includeCompensation=true"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        data = resp.json()
        out = []
        for job in data.get("jobs", []):
            if job.get("isListed") is False:
                continue
            desc = job.get("descriptionPlain") or clean_html_text(job.get("descriptionHtml"))
            job_url = job.get("jobUrl") or f"{self.career_url.rstrip('/')}/{job.get('id')}"
            comp_raw = job.get("compensationTierSummary") or ""
            out.append(
                self.normalize_record(
                    external_job_id=str(job.get("id")),
                    source="ASHBY",
                    source_type="ASHBY",
                    company=self.company_name,
                    title=job.get("title", ""),
                    location=job.get("location", ""),
                    url=job_url,
                    apply_url=job.get("applyUrl") or job_url,
                    description=desc,
                    employment_type=job.get("employmentType"),
                    posted_at=_parse_iso(job.get("publishedAt") or job.get("updatedAt")),
                    salary_raw=comp_raw,
                    raw_jd=job,
                )
            )
        return out


class SmartRecruitersAdapter(BaseAdapter):
    provider_name = "SMARTRECRUITERS"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        company_slug = self.external_company_id.replace("smartrecruiters:", "").strip()
        out: List[Dict[str, Any]] = []
        offset = 0
        limit = 100
        for _ in range(5):  # up to 500 postings per scan
            url = f"https://api.smartrecruiters.com/v1/companies/{company_slug}/postings?limit={limit}&offset={offset}"
            resp = self.request_with_retry("GET", url)
            resp.raise_for_status()
            data = resp.json()
            postings = data.get("content", [])
            if not postings:
                break
            for p in postings:
                loc_obj = p.get("location") or {}
                loc_str = ", ".join(filter(None, [loc_obj.get("city"), loc_obj.get("region"), loc_obj.get("country")]))
                pid = str(p.get("id") or p.get("uuid"))
                apply_url = f"https://jobs.smartrecruiters.com/{company_slug}/{pid}"
                out.append(
                    self.normalize_record(
                        external_job_id=pid,
                        source="SMARTRECRUITERS",
                        source_type="SMARTRECRUITERS",
                        company=self.company_name,
                        title=p.get("name", ""),
                        location=loc_str,
                        url=apply_url,
                        apply_url=apply_url,
                        description=f"{p.get('name', '')} at {self.company_name} ({loc_str}). Department: {(p.get('department') or {}).get('label', '')}",
                        employment_type=(p.get("typeOfEmployment") or {}).get("label"),
                        posted_at=_parse_iso(p.get("releasedDate")),
                        raw_jd=p,
                    )
                )
            if len(postings) < limit:
                break
            offset += limit
        return out


class WorkableAdapter(BaseAdapter):
    provider_name = "WORKABLE"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        url = f"https://apply.workable.com/api/v1/widget/accounts/{self.external_company_id}"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        data = resp.json()
        out = []
        for j in data.get("jobs", []):
            shortcode = str(j.get("shortcode") or j.get("id"))
            job_url = j.get("url") or f"https://apply.workable.com/{self.external_company_id}/j/{shortcode}/"
            loc = ", ".join(filter(None, [j.get("city"), j.get("state"), j.get("country")])) or ("Remote" if j.get("telecommuting") else "")
            out.append(
                self.normalize_record(
                    external_job_id=shortcode,
                    source="WORKABLE",
                    source_type="WORKABLE",
                    company=self.company_name,
                    title=j.get("title", ""),
                    location=loc,
                    url=job_url,
                    apply_url=j.get("application_url") or job_url,
                    description=f"{j.get('title', '')} ({j.get('department', '')}) at {self.company_name} — {loc}",
                    employment_type=j.get("employment_type"),
                    posted_at=_parse_iso(j.get("published_on") or j.get("created_at")),
                    raw_jd=j,
                )
            )
        return out


class RecruiteeAdapter(BaseAdapter):
    provider_name = "RECRUITEE"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        slug = self.external_company_id.strip()
        url = f"https://{slug}.recruitee.com/api/offers/"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        offers = (resp.json() or {}).get("offers", [])
        out = []
        for o in offers:
            if o.get("status") not in (None, "published"):
                continue
            careers_url = o.get("careers_url") or f"https://{slug}.recruitee.com/o/{o.get('slug', '')}"
            apply_url = o.get("careers_apply_url") or careers_url
            out.append(
                self.normalize_record(
                    external_job_id=str(o.get("id")),
                    source="RECRUITEE",
                    source_type="RECRUITEE",
                    company=self.company_name,
                    title=o.get("title", ""),
                    location=o.get("location") or (", ".join(filter(None, [o.get("city"), o.get("country")]))),
                    url=careers_url,
                    apply_url=apply_url,
                    description=clean_html_text(o.get("description") or "") + "\n" + clean_html_text(o.get("requirements") or ""),
                    employment_type=o.get("employment_type_code"),
                    posted_at=_parse_iso(o.get("published_at") or o.get("created_at")),
                    raw_jd=o,
                )
            )
        return out


class PinpointAdapter(BaseAdapter):
    provider_name = "PINPOINT"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        slug = self.external_company_id.strip()
        url = f"https://{slug}.pinpointhq.com/postings.json"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        postings = (resp.json() or {}).get("data", [])
        out = []
        for p in postings:
            loc = (p.get("location") or {}).get("name", "") if isinstance(p.get("location"), dict) else str(p.get("location") or "")
            job_url = p.get("url") or f"https://{slug}.pinpointhq.com/postings/{p.get('id')}"
            out.append(
                self.normalize_record(
                    external_job_id=str(p.get("id")),
                    source="PINPOINT",
                    source_type="PINPOINT",
                    company=self.company_name,
                    title=p.get("title", ""),
                    location=loc,
                    url=job_url,
                    apply_url=p.get("apply_url") or job_url,
                    description=clean_html_text(p.get("description") or p.get("summary") or ""),
                    employment_type=p.get("employment_type"),
                    posted_at=_parse_iso(p.get("published_at") or p.get("created_at")),
                    salary_raw=p.get("compensation"),
                    raw_jd=p,
                )
            )
        return out


class WorkdayAdapter(BaseAdapter):
    provider_name = "WORKDAY"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        cxs_url = self.career_url
        if "/wday/cxs/" not in cxs_url and "|" in (self.external_company_id or ""):
            # Format: tenant|wd5|site_name
            parts = self.external_company_id.split("|")
            if len(parts) == 3:
                cxs_url = f"https://{parts[0]}.{parts[1]}.myworkdayjobs.com/wday/cxs/{parts[0]}/{parts[2]}/jobs"

        base_origin = cxs_url.split("/wday/cxs/")[0] if "/wday/cxs/" in cxs_url else cxs_url
        # Derive public career portal path from CXS URL: /wday/cxs/{tenant}/{site}/jobs -> /{site}
        site_path = ""
        m_site = re.search(r"/wday/cxs/[^/]+/([^/]+)/jobs", cxs_url)
        if m_site:
            site_path = f"/{m_site.group(1)}"

        out: List[Dict[str, Any]] = []
        offset = 0
        limit = 20
        for _ in range(3):  # up to 60 latest postings per scan
            resp = self.request_with_retry(
                "POST",
                cxs_url,
                headers={"Content-Type": "application/json", "Accept": "application/json"},
                json_body={"appliedFacets": {}, "limit": limit, "offset": offset, "searchText": ""},
            )
            resp.raise_for_status()
            data = resp.json()
            postings = data.get("jobPostings", [])
            if not postings:
                break
            for p in postings:
                ext_path = p.get("externalPath", "")
                job_url = urljoin(base_origin, f"{site_path}{ext_path}") if ext_path else self.career_url
                bullets = " | ".join(p.get("bulletFields") or [])
                ext_id = str((p.get("bulletFields") or [ext_path])[0])
                out.append(
                    self.normalize_record(
                        external_job_id=ext_id,
                        source="WORKDAY",
                        source_type="WORKDAY",
                        company=self.company_name,
                        title=p.get("title", ""),
                        location=p.get("locationsText", ""),
                        url=job_url,
                        apply_url=job_url,
                        description=f"{p.get('title', '')} — {bullets}",
                        raw_jd=p,
                    )
                )
            if len(postings) < limit:
                break
            offset += limit
        return out


class BreezyAdapter(BaseAdapter):
    provider_name = "BREEZY"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        slug = self.external_company_id.strip()
        url = f"https://{slug}.breezy.hr/json"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        items = resp.json()
        if not isinstance(items, list):
            return []
        out = []
        for p in items:
            loc_obj = p.get("location") or {}
            loc = loc_obj.get("name") or (", ".join(filter(None, [loc_obj.get("city"), loc_obj.get("country", {}).get("name") if isinstance(loc_obj.get("country"), dict) else None])))
            job_url = p.get("url") or f"https://{slug}.breezy.hr/p/{p.get('friendly_id', p.get('id'))}"
            out.append(
                self.normalize_record(
                    external_job_id=str(p.get("id")),
                    source="BREEZY",
                    source_type="BREEZY",
                    company=self.company_name,
                    title=p.get("name", ""),
                    location=loc,
                    url=job_url,
                    apply_url=job_url,
                    description=f"{p.get('name', '')} in {p.get('department', '')} ({loc})",
                    employment_type=(p.get("type") or {}).get("name") if isinstance(p.get("type"), dict) else None,
                    posted_at=_parse_iso(p.get("published_date")),
                    raw_jd=p,
                )
            )
        return out


class PersonioAdapter(BaseAdapter):
    provider_name = "PERSONIO"
    integration_method = "XML_FEED"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        slug = self.external_company_id.strip()
        url = f"https://{slug}.jobs.personio.de/xml"
        resp = self.request_with_retry("GET", url)
        resp.raise_for_status()
        root = ET.fromstring(resp.text)
        out = []
        for pos in root.findall(".//position"):
            pid = (pos.findtext("id") or "").strip()
            title = (pos.findtext("name") or "").strip()
            office = (pos.findtext("office") or "").strip()
            emp = (pos.findtext("employmentType") or "").strip()
            descs = [clean_html_text(d.findtext("value") or "") for d in pos.findall(".//jobDescription")]
            job_url = f"https://{slug}.jobs.personio.de/job/{pid}"
            out.append(
                self.normalize_record(
                    external_job_id=pid,
                    source="PERSONIO",
                    source_type="PERSONIO",
                    company=self.company_name,
                    title=title,
                    location=office,
                    url=job_url,
                    apply_url=job_url,
                    description="\n".join(filter(None, descs)),
                    employment_type=emp,
                    posted_at=_parse_iso(pos.findtext("createdAt")),
                    raw_jd={"id": pid, "office": office, "department": pos.findtext("department")},
                )
            )
        return out


class BambooHRAdapter(BaseAdapter):
    provider_name = "BAMBOOHR"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        slug = self.external_company_id.strip()
        url = f"https://{slug}.bamboohr.com/careers/list"
        resp = self.request_with_retry("GET", url, headers={"Accept": "application/json"})
        resp.raise_for_status()
        data = resp.json()
        out = []
        for j in data.get("result", []):
            jid = str(j.get("id"))
            loc_obj = j.get("location") or {}
            loc = ", ".join(filter(None, [loc_obj.get("city"), loc_obj.get("state"), loc_obj.get("country")]))
            job_url = f"https://{slug}.bamboohr.com/careers/{jid}"
            out.append(
                self.normalize_record(
                    external_job_id=jid,
                    source="BAMBOOHR",
                    source_type="BAMBOOHR",
                    company=self.company_name,
                    title=j.get("jobOpeningName", ""),
                    location=loc,
                    url=job_url,
                    apply_url=job_url,
                    description=f"{j.get('jobOpeningName', '')} — Department: {j.get('departmentLabel', '')} ({loc})",
                    employment_type=j.get("employmentStatusLabel"),
                    raw_jd=j,
                )
            )
        return out


class TeamtailorAdapter(BaseAdapter):
    provider_name = "TEAMTAILOR"
    auth_required = True
    integration_method = "AUTH_API"

    def discover_jobs(self) -> List[Dict[str, Any]]:
        token = os.getenv("TEAMTAILOR_API_KEY")
        if not token:
            raise AuthRequiredError("TEAMTAILOR_API_KEY not configured for Teamtailor API v1.")
        resp = self.request_with_retry(
            "GET",
            "https://api.teamtailor.com/v1/jobs",
            headers={"Authorization": f"Token token={token}", "X-Api-Version": "20210218"},
        )
        resp.raise_for_status()
        data = resp.json().get("data", [])
        out = []
        for item in data:
            attrs = item.get("attributes") or {}
            links = item.get("links") or {}
            job_url = links.get("careersite-job-url") or self.career_url
            out.append(
                self.normalize_record(
                    external_job_id=str(item.get("id")),
                    source="TEAMTAILOR",
                    source_type="TEAMTAILOR",
                    company=self.company_name,
                    title=attrs.get("title", ""),
                    location=attrs.get("remote-status", ""),
                    url=job_url,
                    apply_url=links.get("careersite-job-apply-url") or job_url,
                    description=clean_html_text(attrs.get("body")),
                    posted_at=_parse_iso(attrs.get("created-at")),
                    raw_jd=item,
                )
            )
        return out


class ConfigurableEnterpriseATSAdapter(BaseAdapter):
    """
    Documented enterprise ATS adapters (Zoho Recruit, iCIMS, Jobvite, Oracle Recruiting,
    SAP SuccessFactors, Eightfold) that integrate via official public career JSON feeds
    when exposed or configured API tokens — never bypassing auth or protections.
    """
    auth_required = True
    integration_method = "AUTH_API"

    def __init__(self, provider: str, env_key: str, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.provider_name = provider
        self.env_key = env_key

    def discover_jobs(self) -> List[Dict[str, Any]]:
        api_key = os.getenv(self.env_key) if self.env_key else None
        if not api_key:
            raise AuthRequiredError(
                f"{self.provider_name} requires official API/tenant credentials ({self.env_key}) or an approved public feed URL."
            )
        raise AuthRequiredError(f"{self.provider_name} tenant endpoint must be configured per organization.")
