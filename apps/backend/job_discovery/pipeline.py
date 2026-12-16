import json
import logging
import os
import time
from datetime import datetime, timedelta
from typing import Any, Dict, List

import redis
from sqlalchemy.orm import Session

import models
from job_discovery.adapters import (
    AdapterResult,
    ArbeitnowAdapter,
    AshbyAdapter,
    AuthRequiredError,
    BambooHRAdapter,
    BreezyAdapter,
    ConfigurableEnterpriseATSAdapter,
    GreenhouseAdapter,
    HackerNewsAdapter,
    HimalayasAdapter,
    LeverAdapter,
    PersonioAdapter,
    PinpointAdapter,
    RateLimitedError,
    RecruiteeAdapter,
    RemoteOKAdapter,
    RemotiveAdapter,
    SmartRecruitersAdapter,
    TeamtailorAdapter,
    USAJobsAdapter,
    WeWorkRemotelyAdapter,
    WorkableAdapter,
    WorkdayAdapter,
)
from job_discovery.connectors import (
    DirectCareerPageConnector,
    InternshalaConnector,
    LinkedInConnector,
    NaukriConnector,
)
from job_discovery.deduplication import find_duplicate_job, merge_provenance

logger = logging.getLogger(__name__)

ENTERPRISE_AUTH_ADAPTERS = {
    "ZOHO_RECRUIT": "ZOHO_RECRUIT_TOKEN",
    "ICIMS": "ICIMS_API_KEY",
    "JOBVITE": "JOBVITE_API_KEY",
    "ORACLE_RECRUITING": "ORACLE_RECRUITING_TOKEN",
    "SAP_SUCCESSFACTORS": "SAP_SF_API_KEY",
    "EIGHTFOLD": "EIGHTFOLD_API_KEY",
}


class JobDiscoveryPipeline:
    def __init__(self, db: Session):
        self.db = db

    def get_connector(self, source: models.JobSourceRegistry):
        stype = (source.source_type or "").upper()
        args = (source.company, source.external_company_id or "", source.career_url or "")

        mapping = {
            "GREENHOUSE": GreenhouseAdapter,
            "LEVER": LeverAdapter,
            "ASHBY": AshbyAdapter,
            "SMARTRECRUITERS": SmartRecruitersAdapter,
            "WORKABLE": WorkableAdapter,
            "RECRUITEE": RecruiteeAdapter,
            "PINPOINT": PinpointAdapter,
            "WORKDAY": WorkdayAdapter,
            "BREEZY": BreezyAdapter,
            "PERSONIO": PersonioAdapter,
            "BAMBOOHR": BambooHRAdapter,
            "TEAMTAILOR": TeamtailorAdapter,
            "REMOTIVE": RemotiveAdapter,
            "REMOTEOK": RemoteOKAdapter,
            "HIMALAYAS": HimalayasAdapter,
            "ARBEITNOW": ArbeitnowAdapter,
            "HACKER_NEWS": HackerNewsAdapter,
            "WE_WORK_REMOTELY": WeWorkRemotelyAdapter,
            "USAJOBS": USAJobsAdapter,
            "LINKEDIN": LinkedInConnector,
            "INTERNSHALA": InternshalaConnector,
            "NAUKRI": NaukriConnector,
        }
        if stype in mapping:
            return mapping[stype](*args)
        if stype in ENTERPRISE_AUTH_ADAPTERS:
            return ConfigurableEnterpriseATSAdapter(stype, ENTERPRISE_AUTH_ADAPTERS[stype], *args)
        if stype in ("DIRECT_CAREER", "CAREER_PAGE", "RSS"):
            return DirectCareerPageConnector(*args)
        if stype in ("CAREER_LINK_ONLY", "PORTAL_AUTH_REQUIRED", "INDEED", "GLASSDOOR", "ZIPRECRUITER", "MONSTER", "WELLFOUND", "INSTAHYRE", "CUTSHORT", "FOUNDIT", "APNA", "FRESHERSWORLD", "YC_STARTUP"):
            raise AuthRequiredError(f"{stype} does not expose an unrestricted public API; official link preserved.")
        raise ValueError(f"Unsupported source type: {source.source_type}")

    def run_discovery(self, source_id: str, fresh_only: bool = False, force: bool = False):
        source = self.db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
        if not source or (not source.enabled and not force):
            return {"status": "SKIPPED", "new_jobs": 0}

        now = datetime.utcnow()
        try:
            r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)
            if not force and r.get("automation:discovery_paused") == b"1":
                return {"status": "PAUSED", "new_jobs": 0}
        except Exception:
            pass

        if not force and source.circuit_open_until and source.circuit_open_until > now:
            return {"status": source.status, "new_jobs": 0, "reason": "Circuit breaker open"}
        if not force and source.rate_limited_until and source.rate_limited_until > now:
            return {"status": "RATE_LIMITED", "new_jobs": 0, "reason": "Rate-limit cooldown"}

        t0 = time.time()
        try:
            connector = self.get_connector(source)
            if hasattr(connector, "fetch"):
                res: AdapterResult = connector.fetch()
                if res.status != "ACTIVE":
                    raise RuntimeError(f"[{res.status}:{res.http_status}] {res.error}")
                jobs = res.jobs
                http_status = res.http_status or 200
                duration_ms = res.duration_ms
            else:
                jobs = connector.discover_jobs()
                http_status = 200
                duration_ms = int((time.time() - t0) * 1000)

            if fresh_only:
                jobs = [j for j in jobs if j.get("is_fresh", True)]

            source.jobs_found = len(jobs)
            new_jobs, deduped_count = self.deduplicate_and_save(jobs, source)

            # Health telemetry updates
            prev_scans = source.total_scans or 0
            prev_avg = source.avg_duration_ms or duration_ms
            source.total_scans = prev_scans + 1
            source.last_duration_ms = duration_ms
            source.avg_duration_ms = int(((prev_avg * prev_scans) + duration_ms) / (prev_scans + 1))
            source.last_http_status = http_status
            source.last_success_at = now
            source.last_scan_at = now
            source.next_scan_at = now + timedelta(minutes=source.scan_interval_minutes or 60)
            source.status = "ACTIVE"
            source.last_error = None
            source.consecutive_errors = 0
            source.rate_limited_until = None
            source.circuit_open_until = None
            if new_jobs:
                source.last_job_discovered_at = now

            self.db.add(models.SourceHealthLog(
                source_id=source.id,
                status="ACTIVE",
                http_status=http_status,
                duration_ms=duration_ms,
                jobs_found=len(jobs),
                new_jobs=len(new_jobs),
            ))

            from services.job_engine import JobEngineService
            job_engine = JobEngineService(self.db)
            matched_and_alerted = 0
            for db_job in new_jobs:
                try:
                    eng_res = job_engine.process_new_job(db_job.id, send_alerts=True)
                    if eng_res and eng_res.get("alert_dispatched"):
                        matched_and_alerted += 1
                except Exception as e:
                    logger.error(f"Error processing new job {db_job.id}: {e}")

            self.db.commit()
            return {
                "status": "SUCCESS",
                "total_discovered": len(jobs),
                "new_jobs": len(new_jobs),
                "deduplicated": deduped_count,
                "alerts_sent": matched_and_alerted,
                "duration_ms": duration_ms,
            }

        except Exception as e:
            self.db.rollback()
            source = self.db.query(models.JobSourceRegistry).filter_by(id=source_id).first()
            if not source:
                return {"status": "ERROR", "error": str(e)[:500]}
            duration_ms = int((time.time() - t0) * 1000)
            err_str = str(e)[:500]
            lower_err = err_str.lower()
            source.last_error_at = now
            source.last_error = err_str
            source.last_scan_at = now
            source.last_duration_ms = duration_ms
            source.total_scans = (source.total_scans or 0) + 1
            source.error_count = (source.error_count or 0) + 1
            source.consecutive_errors = (source.consecutive_errors or 0) + 1

            http_code = None
            if "429" in lower_err or "rate_limited" in lower_err or "too many requests" in lower_err:
                source.status = "RATE_LIMITED"
                http_code = 429
                source.rate_limited_until = now + timedelta(minutes=60)
            elif "auth_required" in lower_err or "401" in lower_err or "403" in lower_err or "credentials" in lower_err:
                source.status = "AUTH_REQUIRED"
                http_code = 401
                source.circuit_open_until = now + timedelta(hours=12)
            elif "unavailable" in lower_err or "404" in lower_err or "not found" in lower_err:
                source.status = "UNAVAILABLE"
                http_code = 404
                source.circuit_open_until = now + timedelta(hours=6)
            else:
                source.status = "DEGRADED"
                # Exponential backoff circuit breaker after 3 errors
                if source.consecutive_errors >= 3:
                    backoff_mins = min(360, 15 * (2 ** (source.consecutive_errors - 3)))
                    source.circuit_open_until = now + timedelta(minutes=backoff_mins)

            source.last_http_status = http_code
            source.next_scan_at = source.circuit_open_until or source.rate_limited_until or (now + timedelta(minutes=source.scan_interval_minutes or 60))

            self.db.add(models.SourceHealthLog(
                source_id=source.id,
                status=source.status,
                http_status=http_code,
                duration_ms=duration_ms,
                jobs_found=0,
                new_jobs=0,
                error_detail=err_str[:250],
            ))
            self.db.commit()
            logger.warning(f"Source {source.company} ({source.source_type}) -> {source.status}: {err_str[:160]}")
            return {"status": source.status, "error": err_str}

    def deduplicate_and_save(self, raw_jobs: List[Dict[str, Any]], source: models.JobSourceRegistry):
        new_jobs: List[models.Job] = []
        deduped = 0
        seen_ext = set()
        seen_canon = set()

        def _clean(val: Any) -> Any:
            if isinstance(val, str):
                return val.replace("\x00", "")
            return val

        for rj in raw_jobs:
            ext_id = _clean(rj.get("external_job_id"))
            source_name = _clean(rj.get("source") or source.source_type)
            title = _clean((rj.get("title") or "").strip())
            company = _clean((rj.get("company") or source.company or "").strip())
            canon_key = rj.get("canonical_key")
            if not title or not ext_id:
                continue
            if (str(ext_id), source_name) in seen_ext or (canon_key and canon_key in seen_canon):
                deduped += 1
                continue

            existing = find_duplicate_job(self.db, rj)
            if existing:
                merge_provenance(existing, rj, source_name)
                deduped += 1
                continue

            seen_ext.add((str(ext_id), source_name))
            if canon_key:
                seen_canon.add(canon_key)

            prov_init = [{
                "source": source_name,
                "external_job_id": str(ext_id),
                "url": _clean(rj.get("url")),
                "apply_url": _clean(rj.get("apply_url") or rj.get("url")),
                "seen_at": datetime.utcnow().isoformat(),
            }]

            raw_jd_clean = rj.get("raw_jd") or {}
            if not isinstance(raw_jd_clean, dict):
                raw_jd_clean = {}

            db_job = models.Job(
                external_job_id=str(ext_id),
                source=source_name,
                source_type=_clean(rj.get("source_type") or source.source_type),
                title=title,
                company=company,
                company_website=_clean(rj.get("company_website") or source.website),
                location=_clean(rj.get("location")),
                country=_clean(rj.get("country")),
                city=_clean(rj.get("city")),
                work_mode=rj.get("work_mode"),
                url=_clean(rj.get("url")),
                apply_url=_clean(rj.get("apply_url") or rj.get("url")),
                description=_clean(rj.get("description")),
                employment_type=_clean(rj.get("employment_type")),
                experience_min_years=rj.get("experience_min_years"),
                experience_max_years=rj.get("experience_max_years"),
                salary_min=rj.get("salary_min"),
                salary_max=rj.get("salary_max"),
                currency=rj.get("currency"),
                salary_text=_clean(rj.get("salary_text")),
                posted_at=rj.get("posted_at") or datetime.utcnow(),
                last_verified_at=datetime.utcnow(),
                application_deadline=rj.get("application_deadline"),
                is_fresh=rj.get("is_fresh", True),
                canonical_key=canon_key,
                provenance=prov_init,
                raw_jd=raw_jd_clean,
            )
            try:
                with self.db.begin_nested():
                    self.db.add(db_job)
                    self.db.flush()
                new_jobs.append(db_job)
            except Exception as row_err:
                logger.warning(f"Skipping duplicate/malformed job {ext_id} from {source_name}: {row_err}")
                deduped += 1

        for db_job in new_jobs:
            self.emit_discovery_event(db_job)
        return new_jobs, deduped

    def emit_discovery_event(self, job: models.Job):
        try:
            r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)
            payload = {
                "event": "JOB_DISCOVERED",
                "data": {
                    "id": str(job.id),
                    "title": job.title,
                    "company": job.company,
                    "source": job.source,
                    "location": job.location,
                    "url": job.apply_url or job.url,
                },
            }
            r.publish("global_events", json.dumps(payload))
        except Exception:
            pass
