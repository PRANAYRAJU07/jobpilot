import sys
import os
import re

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), ".")))
if "/app" not in sys.path:
    sys.path.append("/app")

from database import SessionLocal
import models


def fix_sources():
    db = SessionLocal()
    try:
        # 1. Atlassian: uses official JSON endpoint (200 OK, 200+ listings)
        atlassian = db.query(models.JobSourceRegistry).filter_by(company="Atlassian").first()
        if atlassian:
            atlassian.source_type = "DIRECT_CAREER"
            atlassian.external_company_id = "atlassian:listings"
            atlassian.career_url = "https://www.atlassian.com/endpoint/careers/listings"
            atlassian.enabled = True
            atlassian.status = "ACTIVE"
            atlassian.last_error = None
            atlassian.consecutive_errors = 0
            print("Updated Atlassian -> DIRECT_CAREER (official JSON endpoint)")

        # 2. Groww: uses Greenhouse (groww) rather than Lever
        groww = db.query(models.JobSourceRegistry).filter_by(company="Groww").first()
        if groww:
            groww.source_type = "GREENHOUSE"
            groww.external_company_id = "groww"
            groww.career_url = "https://boards.greenhouse.io/groww"
            groww.enabled = True
            groww.status = "ACTIVE"
            groww.last_error = None
            groww.consecutive_errors = 0
            print("Updated Groww -> GREENHOUSE/groww")

        # 3. Companies without public Greenhouse/Lever/Ashby boards: mark UNAVAILABLE cleanly
        unavailable_reasons = {
            "BrowserStack": "BrowserStack uses a custom/Workday careers portal; no public Greenhouse/Lever/Ashby board found.",
            "Mistral AI": "Mistral AI uses a custom careers portal; no public Greenhouse/Lever/Ashby board found.",
            "PhonePe": "PhonePe uses a custom careers portal; no public Greenhouse/Lever/Ashby board found.",
            "Postman": "Postman uses a custom careers portal; no public Greenhouse/Lever/Ashby board found.",
            "Zepto": "Zepto uses a custom careers portal; no public Greenhouse/Lever/Ashby board found.",
        }
        for comp, reason in unavailable_reasons.items():
            src = db.query(models.JobSourceRegistry).filter_by(company=comp).first()
            if src:
                src.enabled = False
                src.status = "UNAVAILABLE"
                src.last_error = reason
                print(f"Marked {comp} -> UNAVAILABLE")

        # 4. Clean existing Internshala company names with concatenated "Actively hiring"
        dirty_jobs = db.query(models.Job).filter(models.Job.company.ilike("%Actively hiring%")).all()
        for j in dirty_jobs:
            cleaned = re.sub(r"\s*Actively\s+hiring\s*$", "", j.company or "", flags=re.IGNORECASE).strip()
            if cleaned and cleaned != j.company:
                j.company = cleaned
        print(f"Cleaned {len(dirty_jobs)} Internshala job company names")

        db.commit()
        print("Source registry and job cleanup complete.")
    finally:
        db.close()


if __name__ == "__main__":
    fix_sources()
