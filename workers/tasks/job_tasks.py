from workers.celery_app import celery_app
import logging
import sys
import os
from datetime import datetime, timedelta

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '../../apps/backend')))

from database import SessionLocal
import models
from job_discovery.pipeline import JobDiscoveryPipeline

logger = logging.getLogger("jobpilot.tasks")


@celery_app.task(name="workers.tasks.job_tasks.schedule_active_sources_task")
def schedule_active_sources_task():
    logger.info("Checking for job sources due for scheduled discovery...")
    try:
        import redis
        r = redis.Redis(host=os.getenv("REDIS_HOST", "redis"), port=6379, db=0, socket_timeout=1)
        if r.get("automation:discovery_paused") == b"1":
            logger.info("Discovery is paused via kill switch; skipping scheduled scans.")
            return
    except Exception:
        pass

    db = SessionLocal()
    try:
        now = datetime.utcnow()
        sources = db.query(models.JobSourceRegistry).filter_by(enabled=True).all()
        queued = 0
        for src in sources:
            if src.status in ("AUTH_REQUIRED", "UNAVAILABLE", "DISABLED"):
                continue
            if src.circuit_open_until and src.circuit_open_until > now:
                continue
            if src.rate_limited_until and src.rate_limited_until > now:
                continue
            should_scan = False
            if not src.last_scan_at:
                should_scan = True
            else:
                interval = src.scan_interval_minutes or 60
                if now >= (src.last_scan_at + timedelta(minutes=interval)):
                    should_scan = True

            if should_scan:
                # Route to dedicated source-family queues if worker listens, else default celery queue
                run_discovery_for_source_task.delay(str(src.id))
                queued += 1
        logger.info(f"Queued {queued} due sources.")
    finally:
        db.close()


@celery_app.task(
    name="workers.tasks.job_tasks.run_discovery_for_source_task",
    autoretry_for=(Exception,),
    retry_backoff=True,
    retry_kwargs={"max_retries": 2},
)
def run_discovery_for_source_task(source_id: str, force: bool = False):
    logger.info(f"Running discovery pipeline for source_id: {source_id}")
    db = SessionLocal()
    try:
        pipeline = JobDiscoveryPipeline(db)
        return pipeline.run_discovery(source_id, force=force)
    finally:
        db.close()


@celery_app.task(name="analyze_jd")
def analyze_jd_task(job_id: str):
    logger.info(f"Analyzing JD for job {job_id}")
    db = SessionLocal()
    try:
        from services.job_engine import JobEngineService
        job_engine = JobEngineService(db)
        job_engine.process_new_job(job_id)
        return {"status": "ELIGIBLE"}
    finally:
        db.close()
