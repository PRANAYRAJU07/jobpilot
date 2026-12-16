# JobPilot AI — Cloud Deployment Guide

## 1. Frontend on Vercel (`apps/frontend`)

- **Framework:** Next.js (`next build --webpack`)
- **Root Directory:** `apps/frontend`
- **Required Environment Variables in Vercel Project Settings:**
  - `NEXT_PUBLIC_API_URL` = `https://<your-backend-domain>/api` (e.g. `https://jobpilot-backend.onrender.com/api`)
  - `NEXT_PUBLIC_WS_URL` = `wss://<your-backend-domain>/ws` (e.g. `wss://jobpilot-backend.onrender.com/ws`)

Trigger a Vercel redeploy whenever updating `NEXT_PUBLIC_*` variables so Next.js bakes the backend origin into client bundles.

## 2. Backend + Workers + PostgreSQL + Redis on Render

`render.yaml` in the repository root provisions the full backend stack in one step:
1. Open **Render Dashboard -> New -> Blueprint** and connect `https://github.com/PRANAYRAJU07/jobpilot`.
2. Render creates `jobpilot-postgres`, `jobpilot-redis`, `jobpilot-backend` (`/api/health`), `jobpilot-worker` (Celery), and `jobpilot-beat` (scheduler) using `Dockerfile.backend`.
3. Set `FRONTEND_URL` on `jobpilot-backend` to your Vercel production URL (all `*.vercel.app` origins are also allowed by CORS automatically).
4. Optionally add `SMTP_USER`, `SMTP_PASSWORD`, `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, and `GMAIL_REDIRECT_URI` for live email alerts and Gmail OAuth sync.
5. Copy the resulting Render service URL into Vercel's `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_WS_URL` and redeploy the frontend.

## 3. Alternative: Railway / AWS ECS

- **Railway:** Point services at `Dockerfile.backend` with attached Postgres & Redis plugins.
- **AWS ECS:** Terraform infrastructure definitions are provided under `infra/environments/production/main.tf`.
