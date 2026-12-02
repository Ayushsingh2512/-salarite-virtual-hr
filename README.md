# Salarite Virtual HR + ATS

This internship assignment prototype demonstrates a Salarite hiring workspace for employers and Virtual HR using fictional startup and MSME recruitment data. The Next.js dashboard uses the project’s FastAPI backend for sign-in, task assignments and history, bookings, and simulated interviews. See the [implementation plan](docs/IMPLEMENTATION_PLAN.md) for the database schema, endpoint contracts, and remaining phases.

## Workflows

- **Employer** — Create a job opening, assign a screening task, follow progress and notes, review interview feedback, and record a hiring decision.
- **Virtual HR** — Work on assigned tasks, manage candidates for authorized employers, book or reschedule interviews, and run simulated Voice, Video, and Chat sessions.
- **Both roles** — Search applications, filter the six-stage recruitment board, and see updates through five-second polling in active tabs.

## Screenshots

![Employer overview with task activity and recruitment counts](docs/screenshots/overview.png)

[Recruitment pipeline](docs/screenshots/pipeline.png) · [Candidate detail and interview feedback](docs/screenshots/candidate-detail.png)

## Stack and architecture

Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide React, TanStack Query, React Hook Form, and Zod power the UI. FastAPI, Pydantic, SQLAlchemy 2.0, and SQLite serve the API. JWT sessions use HTTP-only cookies and backend role and resource checks. Pytest covers API and persistence behavior. Playwright was used for local browser verification.

```mermaid
flowchart LR
    Browser["Employer or Virtual HR browser"] --> Next["Next.js dashboard and same-origin API proxy"]
    Next --> FastAPI["FastAPI modular monolith"]
    FastAPI --> SQLite[("SQLite persisted on a volume or disk")]
```

## Docker quick start

Install Docker with Compose v2 or later. From the repository root, copy `.env.example` to `.env`. Set `JWT_SECRET` to a random secret of at least 32 bytes. For demo access, set `SEED_DEMO=true` and choose separate passwords of 12–128 characters for `DEMO_EMPLOYER_PASSWORD` and `DEMO_HR_PASSWORD`. Keep the default emails or set both demo email variables.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
python -c "import secrets; print(secrets.token_urlsafe(48))"
# Paste the generated key into .env and set the demo options there.
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000) and use your chosen passwords. With the example emails, sign in as `employer@example.com` or `hr@example.com`. Compose publishes the frontend on loopback and reaches FastAPI on its internal network. The local HTTP setup uses `AUTH_COOKIE_SECURE=false`. Both services report health in `docker compose ps`.

```sh
docker compose ps
docker compose logs --tail 100 backend frontend
docker compose exec backend python -m app.seed
docker compose restart
docker compose down
```

Use the explicit seed command if automatic seeding is off and the running backend already has both demo passwords. Repeated seeding preserves existing records and passwords. After editing the Compose environment, run `docker compose up -d` to apply it. The named volume `sqlite_data` survives restart, rebuild, and ordinary `down`. To intentionally erase **all** data in this project's demo volume, back up any data you need, run `docker compose down --volumes`, and start again with seeding enabled.

## Manual local setup

Use Node.js 22 or later and Python 3.12 or later. Run these commands in two PowerShell terminals from the repository root.

**Backend**

```powershell
Set-Location backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

Set `JWT_SECRET` in `backend/.env` or the process environment before signing in. Generate a key with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. For demo data, set `DEMO_EMPLOYER_PASSWORD` and `DEMO_HR_PASSWORD` to passwords of 12–128 characters. The default account emails are `employer@example.com` and `hr@example.com`. Run the seed command before starting the API.

```powershell
.\.venv\Scripts\python.exe -m app.seed
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

The seed command adds two accounts, three job openings, twelve fictional candidates, four recruitment tasks, and three linked fictional interviews. It adds recruitment data to an existing demo once, using the original demo account emails. Set `DATABASE_PATH` to choose a SQLite file. Relative paths resolve from `backend/`. Startup creates schema v2 for a fresh database or applies the transactional v1-to-v2 migration to an existing file, preserving existing users, tasks, and interviews.

Open [FastAPI OpenAPI docs](http://127.0.0.1:8000/docs) for request and response schemas. Login sets an HTTP-only cookie. For direct HTTP clients, retain that cookie and send `Origin: http://127.0.0.1:8000` on authenticated writes. Configure `API_ORIGIN` if the API's address differs and set `AUTH_COOKIE_SECURE=true` when serving over HTTPS.

**Frontend**

```powershell
Set-Location frontend
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd ci
npm.cmd run dev
```

Open [Salarite](http://localhost:3000) and sign in with either seeded account. The login page fills the selected demo account’s email. Set the frontend demo email variables if you used custom emails when seeding.

For an isolated demo, set `EXPOSE_DEMO_ACCOUNTS=true` in `frontend/.env.local` and supply the same demo account passwords used for seeding. Anyone who can open the login page can retrieve those demo passwords. Leave the option off for a real workspace and keep `JWT_SECRET` in the backend environment.

Use `BACKEND_URL` in the frontend if the API uses a different port. Set the backend’s `FRONTEND_ORIGIN` to the exact origin used to open the frontend, including the port. The [same-origin health endpoint](http://localhost:3000/api/v1/health) should return `{"status":"ok"}` when both services are running.

## Applicant tracking

Employers create openings and can link a screening task when assigning it. Both roles can add candidates to authorized open roles, view applications, and update candidate details. Use **Recruitment pipeline** to filter the six stages by opening. Virtual HR can move candidates through screening and shortlisting, then book a linked interview or record that interviewing has begun. Booking a shortlisted candidate moves them to Interviewing. The scheduling HR can record feedback after completing the interview. Employers make final hiring decisions with a required note. Full transitions and API endpoints are documented in the [implementation plan](docs/IMPLEMENTATION_PLAN.md).

## Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `DATABASE_PATH` | Backend | SQLite file. Compose uses `/app/data/salarite.sqlite3`. |
| `JWT_SECRET`, `JWT_TTL_MINUTES` | Backend | Signing key and session lifetime in minutes. |
| `FRONTEND_ORIGIN`, `API_ORIGIN` | Backend | Allowed origins for cookie-authenticated writes. |
| `AUTH_COOKIE_SECURE` | Backend | Set to `true` for HTTPS deployments. |
| `BACKEND_URL` | Frontend server | FastAPI base URL used at runtime. |
| `DEMO_EMPLOYER_EMAIL`, `DEMO_HR_EMAIL` | Both services | Seed account emails and sign-in form defaults. |
| `DEMO_EMPLOYER_PASSWORD`, `DEMO_HR_PASSWORD` | Backend | Used when creating demo accounts. |
| `SEED_DEMO` | Backend container | Runs the idempotent seed before starting FastAPI when set to `true`. |
| `EXPOSE_DEMO_ACCOUNTS` | Frontend server | Optional public password autofill for isolated demos only. Defaults to off and requires supplying the demo passwords to the frontend separately. |
| `PORT` | Containers | Listening port. Defaults to 8000 for FastAPI and 3000 for Next.js. |

The REST API lives under `/api/v1`. The health route is `GET /api/v1/health`. FastAPI serves the OpenAPI UI at `/docs` and the schema at `/openapi.json` on its own origin. With Compose you can inspect those from the backend container or run FastAPI locally on port 8000. See the [API contracts](docs/IMPLEMENTATION_PLAN.md#api-contracts) and [ATS endpoints](docs/IMPLEMENTATION_PLAN.md#applicant-tracking).

## Checks

Run these from `backend/`.

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m ruff format --check .
.\.venv\Scripts\python.exe -m mypy app tests
```

Run these from `frontend/`.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
```

GitHub Actions runs the backend and frontend checks on pushes and pull requests. Browser walkthroughs were run locally. The repository does not include a Playwright CI suite.

## Deploy on Render

1. Create a Docker private service for FastAPI and a Docker web service for Next.js in the same region. Set their root directories to `backend` and `frontend`, respectively. Set Dockerfile Path to `./Dockerfile` and Docker Build Context to `.` for each service.
2. Attach a persistent disk to one paid FastAPI instance at `/app/data`. Verify the backend runtime user (UID 10001) can write there. Set `DATABASE_PATH=/app/data/salarite.sqlite3` and `PORT=8000`. Back up any existing SQLite database before its first migration.
3. Set the backend's `JWT_SECRET` and `AUTH_COOKIE_SECURE=true`. Set `FRONTEND_ORIGIN` to the exact public HTTPS frontend origin and `API_ORIGIN` to the internal API origin, including port 8000.
4. Set the frontend's `BACKEND_URL` to that internal HTTP origin. Set its public health-check path to `/api/v1/health` to check both services.
5. To initialize a demo, set the demo account emails and passwords on the backend and enable `SEED_DEMO=true` for the first startup. Match any custom demo emails on the frontend. Disable automatic seeding after initialization and share the demo passwords through the assignment handoff.

Render requires a paid instance for a persistent disk, and a disk-backed service runs on one instance. [Render Docker deployment](https://render.com/docs/docker) · [Render monorepos](https://render.com/docs/monorepo-support) · [Render persistent disks](https://render.com/docs/disks)

## Known limitations

- Voice, Video, and Chat are simulations. Chat messages and media controls are local to the session interface.
- Live updates poll every five seconds in active tabs.
- SQLite persistence assumes a single backend instance. A single write transaction protects each task update, hiring decision, and scheduling conflict check.
