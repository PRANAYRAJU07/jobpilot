import json
import sys
import os
import unittest
from types import SimpleNamespace
import httpx

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from job_discovery.adapters import (
    GreenhouseAdapter,
    LeverAdapter,
    AshbyAdapter,
    SmartRecruitersAdapter,
    WorkableAdapter,
    RecruiteeAdapter,
    WorkdayAdapter,
    RemotiveAdapter,
    HimalayasAdapter,
    USAJobsAdapter,
)
from job_discovery.adapters.base import canonicalize_url, detect_work_mode, extract_experience_years, extract_salary_fields
from services.search_engine import parse_natural_language_query, compute_user_eligibility_badge
from services.network_service import (
    score_referral_relevance,
    compose_referral_message,
    MESSAGE_FORMATS,
    MESSAGE_TONES,
)


def _mock_client(payload, status_code=200, is_text=False):
    def handler(request: httpx.Request) -> httpx.Response:
        if is_text:
            return httpx.Response(status_code, text=str(payload))
        return httpx.Response(status_code, json=payload)
    return httpx.Client(transport=httpx.MockTransport(handler))


class TestV3Adapters(unittest.TestCase):
    def test_canonical_url_strips_tracking(self):
        u = "https://boards.greenhouse.io/stripe/jobs/123?utm_source=linkedin&gh_src=abc&role=swe/"
        self.assertEqual(canonicalize_url(u), "https://boards.greenhouse.io/stripe/jobs/123?role=swe%2F")

    def test_greenhouse_adapter(self):
        ad = GreenhouseAdapter("Stripe", "stripe", "https://stripe.com/jobs")
        ad.client = _mock_client({
            "jobs": [{
                "id": 991,
                "title": "Software Engineer Intern (Remote)",
                "absolute_url": "https://boards.greenhouse.io/stripe/jobs/991?gh_src=x",
                "location": {"name": "Hyderabad, India"},
                "content": "<p>Python FastAPI 0-1 years experience $120k</p>",
                "updated_at": "2026-12-16T08:00:00Z",
            }]
        })
        res = ad.fetch()
        self.assertEqual(res.status, "ACTIVE")
        self.assertEqual(len(res.jobs), 1)
        j = res.jobs[0]
        self.assertEqual(j["company"], "Stripe")
        self.assertEqual(j["work_mode"], "REMOTE")
        self.assertEqual(j["country"], "India")
        self.assertIn("greenhouse.io", j["apply_url"])

    def test_ashby_adapter(self):
        ad = AshbyAdapter("Notion", "notion", "https://notion.so/careers")
        ad.client = _mock_client({
            "jobs": [{
                "id": "ash-1",
                "title": "AI Engineer",
                "location": "San Francisco, CA",
                "jobUrl": "https://jobs.ashbyhq.com/notion/ash-1",
                "applyUrl": "https://jobs.ashbyhq.com/notion/ash-1/application",
                "descriptionPlain": "Build LLM workflows in Python and React.",
                "employmentType": "FullTime",
                "publishedAt": "2026-12-16T10:00:00Z",
            }]
        })
        res = ad.fetch()
        self.assertEqual(res.status, "ACTIVE")
        self.assertEqual(res.jobs[0]["apply_url"], "https://jobs.ashbyhq.com/notion/ash-1/application")

    def test_lever_adapter(self):
        ad = LeverAdapter("Palantir", "palantir", "https://jobs.lever.co/palantir")
        ad.client = _mock_client([{
            "id": "lev-1",
            "text": "Backend Software Engineer",
            "categories": {"location": "London, UK", "commitment": "Full-time"},
            "hostedUrl": "https://jobs.lever.co/palantir/lev-1",
            "applyUrl": "https://jobs.lever.co/palantir/lev-1/apply",
            "descriptionPlain": "Distributed systems",
            "createdAt": 1765843200000,
        }])
        res = ad.fetch()
        self.assertEqual(res.status, "ACTIVE")
        self.assertEqual(res.jobs[0]["external_job_id"], "lev-1")

    def test_smartrecruiters_pagination(self):
        ad = SmartRecruitersAdapter("Visa", "Visa", "https://jobs.smartrecruiters.com/Visa")
        ad.client = _mock_client({
            "totalFound": 1,
            "content": [{
                "id": "sr-1",
                "name": "Java Developer Fresher",
                "location": {"city": "Bengaluru", "country": "in"},
                "typeOfEmployment": {"label": "Full-time"},
                "releasedDate": "2026-12-15T12:00:00Z",
            }]
        })
        res = ad.fetch()
        self.assertEqual(res.status, "ACTIVE")
        self.assertIn("smartrecruiters.com/Visa/sr-1", res.jobs[0]["apply_url"])

    def test_workable_recruitee_workday_adapters(self):
        wk = WorkableAdapter("Hugging Face", "huggingface", "https://apply.workable.com/huggingface")
        wk.client = _mock_client({
            "jobs": [{
                "shortcode": "HF123",
                "title": "ML Research Intern",
                "location": {"city": "Paris", "country": "France"},
                "telecommuting": True,
                "url": "https://apply.workable.com/huggingface/j/HF123",
                "published_on": "2026-12-15",
            }]
        })
        self.assertEqual(wk.fetch().jobs[0]["work_mode"], "REMOTE")

        rc = RecruiteeAdapter("bunq", "bunq", "https://bunq.recruitee.com")
        rc.client = _mock_client({
            "offers": [{
                "id": 44,
                "title": "Python Engineer",
                "location": "Amsterdam",
                "remote": False,
                "careers_url": "https://bunq.recruitee.com/o/python-engineer",
                "careers_apply_url": "https://bunq.recruitee.com/o/python-engineer/c/new",
                "description": "<p>FastAPI</p>",
            }]
        })
        self.assertEqual(rc.fetch().jobs[0]["external_job_id"], "44")

        wd = WorkdayAdapter("NVIDIA", "nvidia|wd5|NVIDIAExternalCareerSite", "https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite")
        wd.client = _mock_client({
            "total": 1,
            "jobPostings": [{
                "title": "CUDA Engineer",
                "externalPath": "/job/Santa-Clara/CUDA-Engineer_JR1",
                "locationsText": "Santa Clara, CA",
                "postedOn": "Posted Today",
                "bulletFields": ["JR1"],
            }]
        })
        wd_res = wd.fetch()
        self.assertEqual(wd_res.status, "ACTIVE")
        self.assertIn("nvidia.wd5.myworkdayjobs.com", wd_res.jobs[0]["apply_url"])

    def test_portal_adapters_and_auth_status(self):
        rem = RemotiveAdapter("Remotive", "software-dev", "https://remotive.com")
        rem.client = _mock_client({"jobs": [{"id": 5, "title": "Remote Python Dev", "company_name": "Acme", "url": "https://remotive.com/5", "candidate_required_location": "Worldwide"}]})
        self.assertEqual(rem.fetch().jobs[0]["work_mode"], "REMOTE")

        old_key = os.environ.pop("USAJOBS_API_KEY", None)
        try:
            usa = USAJobsAdapter("USAJobs", "software", "https://usajobs.gov")
            res = usa.fetch()
            self.assertEqual(res.status, "AUTH_REQUIRED")
        finally:
            if old_key:
                os.environ["USAJOBS_API_KEY"] = old_key

    def test_429_rate_limit_classification(self):
        ad = LeverAdapter("TestCo", "testco", "https://jobs.lever.co/testco")
        ad.client = _mock_client({"error": "rate limited"}, status_code=429)
        # Monkeypatch sleep so retry is instant
        import job_discovery.adapters.base as base_mod
        orig_sleep = base_mod.time.sleep
        base_mod.time.sleep = lambda _: None
        try:
            res = ad.fetch()
        finally:
            base_mod.time.sleep = orig_sleep
        self.assertEqual(res.status, "RATE_LIMITED")
        self.assertEqual(res.http_status, 429)


class TestNLSearchAndEligibility(unittest.TestCase):
    def test_nl_query_examples(self):
        p1 = parse_natural_language_query("AI/ML internships in Hyderabad for 2027 graduates")
        self.assertTrue(p1["is_internship"])
        self.assertEqual(p1["location_city"], "Hyderabad")
        self.assertEqual(p1["country"], "India")
        self.assertEqual(p1["grad_year"], 2027)
        self.assertEqual(p1["domain"], "AI_ML")

        p2 = parse_natural_language_query("Python backend developer fresher jobs in India")
        self.assertEqual(p2["role_level"], "FRESHER")
        self.assertEqual(p2["country"], "India")
        self.assertIn("Python", p2["skills"])

        p3 = parse_natural_language_query("Remote LLM engineering internships")
        self.assertEqual(p3["work_mode"], "REMOTE")
        self.assertTrue(p3["is_internship"])

        p4 = parse_natural_language_query("Software engineering internships with stipend")
        self.assertTrue(p4["is_internship"])
        self.assertTrue(p4["has_salary"])

        p5 = parse_natural_language_query("Companies hiring freshers with Java and Spring Boot")
        self.assertEqual(p5["role_level"], "FRESHER")
        self.assertIn("Java", p5["skills"])

    def test_eligibility_badges_no_senior_for_student(self):
        profile = SimpleNamespace(graduation_year=2027, preferred_locations=["Hyderabad"])
        senior_job = SimpleNamespace(
            graduation_year_min=None, graduation_year_max=None,
            experience_min_years=6, is_internship=False,
            work_mode="ONSITE", location="Bengaluru", raw_jd={}
        )
        badge, reasons = compute_user_eligibility_badge(senior_job, profile, {"relevance_score": 80, "domain_suitable": True})
        self.assertEqual(badge, "INELIGIBLE")
        self.assertTrue(any("6+" in r for r in reasons))


class TestNetworkPilot(unittest.TestCase):
    def test_referral_relevance_and_composer(self):
        emp = SimpleNamespace(
            company_name="Stripe",
            full_name="Aarav Mehta",
            job_title="Senior AI Engineer",
            department="AI / ML",
            skills=["Python", "PyTorch"],
            location="Bengaluru, India",
            education="IIT Hyderabad B.Tech",
            data_source="GITHUB_PUBLIC",
            profile_url="https://github.com/aarav",
        )
        profile = SimpleNamespace(
            full_name="Pranay Raju",
            education="IIIT Hyderabad B.Tech CS",
            graduation_year=2027,
            location="Hyderabad",
            github="https://github.com/PRANAYRAJU07",
            linkedin="https://linkedin.com/in/pranay",
        )
        skills = [SimpleNamespace(name="Python"), SimpleNamespace(name="FastAPI")]
        projects = [SimpleNamespace(title="JobPilot AI", description="Full-stack AI job discovery platform")]
        job = SimpleNamespace(title="AI Engineering Intern", company="Stripe", apply_url="https://stripe.com/jobs/1", url="https://stripe.com/jobs/1")

        score, reasons = score_referral_relevance(emp, profile, skills, job)
        self.assertGreaterEqual(score, 60)
        self.assertTrue(len(reasons) >= 2)

        for fmt in MESSAGE_FORMATS:
            msg = compose_referral_message(emp, profile, skills, projects, job, format_type=fmt, tone="PROFESSIONAL")
            self.assertIn("body", msg)
            self.assertTrue(len(msg["body"]) > 20)
            if fmt == "LINKEDIN_CONNECTION_REQUEST":
                self.assertLessEqual(len(msg["body"]), 300)


if __name__ == "__main__":
    unittest.main()
