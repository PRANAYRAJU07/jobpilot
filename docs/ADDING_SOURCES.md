# Adding New Job Sources & ATS Connectors to JobPilot AI

JobPilot AI's Global Job Discovery Engine V3 separates **Source Registration** (`job_source_registry` + `company_registry`) from **Reusable Adapters** (`apps/backend/job_discovery/adapters/`).

## 1. Quick Onboarding via UI / API (Zero Code)

If the company uses a supported ATS (`Greenhouse`, `Lever`, `Ashby`, `SmartRecruiters`, `Workable`, `Recruitee`, `Pinpoint`, `Workday`, `Breezy`, `Personio`, `BambooHR`, `Teamtailor`) or exposes schema.org `JobPosting` JSON-LD:

1. Navigate to **`/companies`** and click **Onboard Company URL**, or `POST /api/companies/detect-ats` with `{ "career_url": "https://..." }`.
2. The ATS auto-detector inspects URL patterns and HTML markup, recommends the feed endpoint, and `POST /api/companies` automatically creates both the `CompanyRegistry` record and an active `JobSourceRegistry` feed.

## 2. Registering Seed Companies

Add `(name, domain, career_url, sector, hq_country, github_org)` tuples to `COMPANY_CATALOG` or `(company, stype, slug, url, country, interval, website, method)` tuples to `LIVE_ATS_SOURCES` in:
- `apps/backend/scripts/seed_global_companies.py`

Re-running `python scripts/seed_global_companies.py` is idempotent.

## 3. Writing a Custom Adapter

1. Subclass `BaseAdapter` in `apps/backend/job_discovery/adapters/ats_adapters.py` or `portal_adapters.py`:
   - Respect `self.check_robots_txt(url)` for HTML crawls.
   - Use `self.request_with_retry("GET", url)` for exponential backoff + HTTP `429` handling.
   - Yield records using `self.normalize_record(...)` so URLs are canonicalized and `work_mode`, salary, experience, location, and `canonical_key` are standardized.
   - Raise `AuthRequiredError` if required API credentials are not configured in `.env`.
2. Register the adapter key in `JobDiscoveryPipeline.get_connector` inside `apps/backend/job_discovery/pipeline.py` and `valid_types` inside `apps/backend/routers/sources_router.py`.
3. Add a unit test using `httpx.MockTransport` inside `apps/backend/tests/test_v3_discovery_and_network.py`.

## 4. Compliance Rules

- Never bypass CAPTCHAs, Cloudflare challenges, or authenticated login walls.
- Always preserve the original job posting / company application URL (`apply_url`).
- When a portal blocks automated feeds, register the company with `integration_status = "CAREER_LINK_ONLY"` so users retain a clean direct link.
