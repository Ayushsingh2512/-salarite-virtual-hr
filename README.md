# Salarite Virtual HR + ATS

This internship assignment prototype demonstrates a Salarite hiring workspace for Employers and Virtual HR using fictional startup and MSME recruitment data. The Next.js dashboard uses the project’s FastAPI backend for sign-in, task assignments, candidate progression, bookings, and simulated interviews. Each role has its own dashboard with local greetings, role-specific actions, and Light, Dark, and System themes. See the [implementation plan](docs/IMPLEMENTATION_PLAN.md) for the database schema and endpoint contracts.

## Live demo

[Open the Salarite workspace](https://salarite-virtual-hr-six.vercel.app) · [Render API health](https://salarite-virtual-hr-api-7zbk.onrender.com/api/v1/health)

| Role | Email | Demo password |
| --- | --- | --- |
| Employer | `employer@example.com` | `79d7401751aefa3b59fe37da01f1404e` |
| Virtual HR | `hr@example.com` | `ec119c5f2e9299526741c769643c5261` |

These public accounts are for fictional recruitment data. Render Free can discard the SQLite file on spin-down, restart, or redeploy. Startup recreates the sample accounts and records.

Choose a demo role on the sign-in page to fill its email, then enter the corresponding public demo password. [Final verification, screenshots, and timings](docs/FINAL_VERIFICATION.md) · [GitHub Actions](https://github.com/Ayushsingh2512/-salarite-virtual-hr/actions)

## Workflows

- **Employer** — Create a job opening, assign a screening task, follow progress and notes, review interview feedback, and record a hiring decision.
- **Virtual HR** — Work on assigned tasks, manage candidates for authorized employers, book or reschedule interviews, and run simulated Voice, Video, and Chat sessions.
- **Both roles** — Search applications, filter the six-stage recruitment board, and see near-real-time updates through five-second polling in active tabs. The dashboard indicator reflects request progress, the last successful refresh, stale data, and connectivity.

Voice, Video, and Chat are simulations. The app transmits no interview audio, video, or chat messages.

## Screenshots

![Employer overview with personalized greeting and recruitment metrics](docs/screenshots/final/employer-light.png)

[Light sign-in](docs/screenshots/final/login-light.png) · [Dark sign-in](docs/screenshots/final/login-dark.png) · [Virtual HR overview](docs/screenshots/final/hr-dark.png) · [Recruitment pipeline](docs/screenshots/final/pipeline-dark.png) · [Video simulation](docs/screenshots/final/video-dark.png) · [Mobile Virtual HR overview](docs/screenshots/final/mobile-hr-dark.png)

[Earlier overview capture](docs/screenshots/overview.png) · [Earlier recruitment pipeline capture](docs/screenshots/pipeline.png) · [Candidate detail and interview feedback](docs/screenshots/candidate-detail.png)

## Stack and architecture

Next.js App Router, React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide React, TanStack Query, React Hook Form, and Zod power the UI. FastAPI, Pydantic, SQLAlchemy 2.0, and SQLite serve the API. JWT sessions use HTTP-only cookies and backend role and resource checks. Pytest covers API and persistence behavior. Playwright was used for local browser verification.

```mermaid
flowchart LR
    Browser["Employer or Virtual HR browser"] --> Vercel["Vercel · Next.js frontend"]
    Vercel --> Proxy["Same-origin API proxy · /api/v1"]
    Proxy -->|HTTPS| Render["Render · FastAPI backend"]
    Render --> SQLite[("SQLite on Render")]
```

## Authentication & Authorization

### Authentication

- FastAPI verifies the email and password at `POST /api/v1/auth/login`. Passwords are stored as Argon2id hashes. Successful login issues an HS256-signed JWT in the host-only `salarite_session` cookie scoped to `/api/v1`. The cookie is HTTP-only and SameSite=Lax. Production sets `AUTH_COOKIE_SECURE=true` to restrict it to HTTPS.
- The JWT and cookie share a configurable lifetime of 60 minutes by default (`JWT_TTL_MINUTES`). On protected requests, FastAPI verifies the signature, issuer, audience, issue and expiration times, and subject. It then loads the user and their current role from the database. Logout clears the session cookie. [Session dependency](backend/app/auth.py) · [Authentication routes](backend/app/api/auth.py)
- Login checks the exact `Origin` against `FRONTEND_ORIGIN` and `API_ORIGIN` when the header is present. Login accepts a missing header for clients such as command-line tools. Authenticated writes, including logout, require an allowed origin. The Next.js proxy forwards the origin and cookie to FastAPI. [API proxy](frontend/src/app/api/v1/%5B...path%5D/route.ts)
- The frontend checks `/api/v1/auth/me` before rendering a workspace. It redirects signed-out users to `/login` and signed-in users who open the other role’s workspace to their own dashboard. FastAPI applies its authorization checks to every protected API request. [Workspace guard](frontend/src/components/workspace.tsx)

### Authorization

Role-based access control (RBAC) determines which actions an Employer or Virtual HR user may perform. Resource-level authorization determines which records that action can access. For example, the Employer role can cancel tasks, and the task lookup limits cancellation to active tasks owned by the signed-in Employer. FastAPI enforces role restrictions through its dependencies and applies resource scopes in queries and service checks. [Role dependencies](backend/app/auth.py) · [Task service](backend/app/tasks.py)

### Role Permission Matrix

✓ means the role may perform the action within the stated scope and lifecycle rules. ✗ means the role lacks permission for that action.

| Permission | Employer | Virtual HR |
| --- | --- | --- |
| View job openings and their stage counts | ✓ Own openings | ✓ Openings for employers linked by membership |
| Create job openings | ✓ Under own account | ✗ |
| Edit job openings | ✓ Own openings, including closed openings | ✗ |
| Close job openings | ✓ Own openings. Closure blocks new applications. | ✗ |
| List eligible task assignees or employers | ✓ Virtual HR users linked to their account | ✓ Employers linked to their account |
| Create and assign tasks | ✓ Own tasks, assigned to a linked Virtual HR user. An optional opening must be their own. | ✗ |
| View tasks and task history | ✓ Own tasks and their recorded updates | ✓ Tasks assigned to them and their recorded updates |
| Edit task details | ✓ Own Pending or In Progress tasks. Can edit title, description, priority, due date, and linked opening. | ✗ |
| Cancel tasks | ✓ Own Pending or In Progress tasks | ✗ |
| Start tasks | ✗ | ✓ Assigned tasks in Pending |
| Update task progress | ✗ | ✓ Assigned Pending or In Progress tasks. Pending stays at 0% until started. |
| Complete tasks | ✗ | ✓ Assigned tasks in In Progress. Completion sets progress to 100%. |
| Add task progress notes | ✗ | ✓ Assigned Pending or In Progress tasks, including note-only updates |
| View candidates and stage history | ✓ Candidates for own openings | ✓ Candidates for employers linked by membership |
| Add candidates | ✓ Own open job openings | ✓ Open jobs for employers linked by membership |
| Edit candidate details and recruitment notes | ✓ Own candidate records | ✓ Candidate records for employers linked by membership |
| Screen and shortlist candidates | ✓ Own candidates, through allowed stage transitions | ✓ Candidates for employers linked by membership, through allowed stage transitions |
| Change non-final pipeline stages and add stage notes | ✓ Own candidates, through allowed stage transitions | ✓ Candidates for employers linked by membership, through allowed stage transitions |
| Select candidates | ✓ Own candidates in Interviewing, with a decision note | ✗ |
| Reject candidates | ✓ Own candidates in any non-final stage, with a decision note | ✗ |
| Schedule interviews | ✗ | ✓ For employers linked by membership. See booking rules below. |
| Reschedule interviews or change mode | ✗ | ✓ Interviews they scheduled that are still Scheduled |
| Cancel interviews | ✗ | ✓ Interviews they scheduled that are Scheduled or In Progress |
| Conduct simulated Voice, Video, or Chat interviews | ✗ | ✓ Interviews they scheduled. Start a Scheduled interview, run one session at a time, and complete an In Progress interview. |
| Submit or edit interview feedback | ✗ | ✓ Completed interviews they scheduled |
| View interviews and feedback | ✓ Interviews for their own employer account | ✓ Interviews they scheduled |
| View recruitment activity | ✓ Recent task and candidate activity for own resources | ✓ Recent updates on assigned tasks and candidate activity for employers linked by membership |
| Access the Employer dashboard | ✓ Own scoped summary and Employer metrics | ✗ |
| Access the Virtual HR dashboard | ✗ | ✓ Own scoped summary and Virtual HR work queue |

Non-final pipeline transitions are Applied → Screening, Screening → Shortlisted or Applied, Shortlisted → Interviewing or Screening, and Interviewing → Shortlisted. Selected and Rejected are terminal stages. Candidate detail edits are separate from stage changes, and email addresses must be unique per opening. Task details can be edited separately from task progress. The API does not expose task reassignment. [Recruitment routes](backend/app/api/recruitment.py) · [Stage rules](backend/app/recruitment.py) · [Task routes](backend/app/api/tasks.py)

Booking and rescheduling require a future start and a slot that does not overlap another active booking for the same scheduler. A linked candidate must belong to the booking’s employer and be Shortlisted or Interviewing. Booking a Shortlisted candidate moves them to Interviewing. A linked task must belong to that employer and be assigned to the scheduler. If the task links to an opening and the booking links to a candidate, both must refer to the same opening. Interview mode controls simulate the session in the frontend. FastAPI enforces who can start, complete, or cancel it. [Interview routes](backend/app/api/interviews.py) · [Interview service](backend/app/interviews.py)

### Resource isolation

- **Employers** access openings, candidates, tasks, and interviews through their own employer ID. Candidate and task history follow the scope of their parent record.
- **Virtual HR** access openings and candidates through employer membership. Task access uses the assignee’s ID. Interview access uses the scheduler’s ID, including interviews linked to a candidate they can view. Employer membership is also checked when scheduling an interview.
- The dashboard and activity views use those same scopes. `GET /api/v1/dashboard/summary` supplies the caller’s role-specific overview. List filters narrow the results within the caller’s scope. [Recruitment scopes](backend/app/recruitment.py) · [Dashboard route](backend/app/api/dashboard.py)

### Unauthorized access

| Response | When FastAPI returns it |
| --- | --- |
| `401 Unauthorized` | Login credentials are invalid, the session cookie is missing, or the token is invalid, expired, or refers to a user who no longer exists. |
| `403 Forbidden` | The caller fails a role check, Virtual HR attempts a final hiring decision on a candidate they can access, or the request origin fails validation. |
| `404 Not Found` | The requested record is missing or outside the caller’s resource scope. The same response conceals whether an inaccessible record exists. Invalid related scopes, such as an assignee outside the Employer’s membership, also produce 404. |

## Docker quick start

Docker Compose is optional for local development. Install Docker with Compose v2 or later. From the repository root, copy `.env.example` to `.env`. Set `JWT_SECRET` to a random secret of at least 32 bytes. For demo access, set `SEED_DEMO=true` and choose separate passwords of 12–128 characters for `DEMO_EMPLOYER_PASSWORD` and `DEMO_HR_PASSWORD`. Keep the default emails or set both demo email variables.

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

Use Node.js 22–24 and Python 3.12 or later. Run these commands in two PowerShell terminals from the repository root.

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
| `SEED_DEMO` | Backend startup script | Runs the idempotent seed before starting FastAPI when set to `true`. Compose and Render use the script. |
| `EXPOSE_DEMO_ACCOUNTS` | Frontend server | Optional public password autofill for isolated demos only. Defaults to off and requires supplying the demo passwords to the frontend separately. |
| `PORT` | Render and containers | Listening port. Render supplies it automatically. Locally it defaults to 8000 for FastAPI and 3000 for Next.js. |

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

## Deploy on Vercel and Render

Connect both services to the [GitHub repository](https://github.com/Ayushsingh2512/-salarite-virtual-hr) and select `main` for production. Create the Render service to obtain its HTTPS origin, then deploy Vercel with that origin. Once Vercel assigns its production domain, set Render’s `FRONTEND_ORIGIN` to that exact HTTPS origin and redeploy Render before signing in.

### Render backend

| Setting | Value |
| --- | --- |
| Service | Web Service |
| Root Directory | `backend` |
| Runtime | Python 3 |
| Python version | `PYTHON_VERSION=3.14.10`, matching CI |
| Build Command | `python -m pip install -r requirements.lock` |
| Start Command | `sh ./docker-entrypoint.sh` |
| Health Check Path | `/api/v1/health` |

The startup script optionally runs `python -m app.seed` and then executes Uvicorn with `app.main:app --host 0.0.0.0 --port "$PORT"` using the port Render supplies. On startup, FastAPI creates schema v2 for an empty database and retains the existing v1-to-v2 upgrade path. Schema and seed changes stay out of the build command. [Render FastAPI setup](https://render.com/docs/deploy-fastapi) · [Render Python versions](https://render.com/docs/python-version)

| Environment variable | Value |
| --- | --- |
| `JWT_SECRET` | Required for authentication. Generate a random secret of at least 32 bytes using the command in the local setup. Keep it stable across deploys. |
| `AUTH_COOKIE_SECURE` | `true` for the public HTTPS frontend. |
| `FRONTEND_ORIGIN` | Exact Vercel production origin, such as `https://<project>.vercel.app`, with no path or trailing slash. |
| `API_ORIGIN` | Exact HTTPS origin assigned by Render, such as `https://<service>.onrender.com`. This also permits direct cookie-authenticated writes from that origin. |
| `DATABASE_PATH` | `/tmp/salarite.sqlite3` for a disposable Free demo. For durable storage use `/opt/render/project/src/storage/salarite.sqlite3` with a disk mounted at `/opt/render/project/src/storage`. |
| `SEED_DEMO` | Optional, defaults to `false`. Set to `true` to provision the sample data before Uvicorn starts. |
| `DEMO_EMPLOYER_PASSWORD`, `DEMO_HR_PASSWORD` | Required when seeding a fresh database. Choose separate passwords of 12–128 characters and share them privately for the demo. |
| `DEMO_EMPLOYER_EMAIL`, `DEMO_HR_EMAIL` | Optional. Defaults are `employer@example.com` and `hr@example.com`. |
| `JWT_TTL_MINUTES`, `APP_NAME` | Optional. Defaults are `60` and `Salarite Virtual HR API`. |

Keep seeding enabled on the Free demo so a fresh instance can recreate both accounts and its fictional records. Rerunning the seed against the same SQLite file leaves the existing rows and passwords intact.

### Vercel frontend

| Setting | Value |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `frontend` |
| Node.js version | `24.x`, compatible with the repository's Node.js engine range |
| Install Command | `npm ci` |
| Build Command | `npm run build` |
| Output Directory | Framework default |
| Fluid Compute | Enabled |
| Automatically expose System Environment Variables | Enabled so the app receives `VERCEL=1` |

Set the **Production** environment variable `BACKEND_URL` to the Render HTTPS origin with no path or trailing slash. If demo emails differ from the defaults, set `DEMO_EMPLOYER_EMAIL` and `DEMO_HR_EMAIL` to match Render. Keep `EXPOSE_DEMO_ACCOUNTS` disabled and store the JWT key and demo passwords only on Render. The dashboard uses relative `/api/v1` URLs and needs no `NEXT_PUBLIC` deployment variable. Vercel builds with its Next.js integration, while local Docker builds retain standalone output. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build) · [Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [System environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

Use one canonical HTTPS production domain, either Vercel’s assigned domain or a custom domain added under **Settings → Domains**. Use that URL for the demo. Preview and alternate domains cannot sign in through the production backend because FastAPI checks the exact origin on browser login and authenticated writes. If the production domain changes, update Render's `FRONTEND_ORIGIN` to match. The Next.js proxy forwards `Origin` and the session `Cookie` to Render and relays `Set-Cookie` back to the browser. The session cookie is host-only, HTTP-only, Secure, and SameSite=Lax, scoped to `/api/v1` on the frontend. Browser requests stay same-origin, so the application needs no cross-origin browser cookie or CORS configuration. [Vercel custom domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain)

### Free-tier behavior and smoke test

- Render Free idles after 15 minutes without traffic and typically takes about a minute to wake. On Vercel the proxy waits up to 75 seconds within a 90-second function budget. If startup takes longer or the Render loading page appears, open the health endpoint, wait for `{"status":"ok"}`, and retry sign-in. If a write timed out, check whether it succeeded before resubmitting. [Render Free](https://render.com/docs/free) · [Vercel function duration](https://vercel.com/docs/functions/configuring-functions/duration)
- Render Free uses ephemeral storage. SQLite files, account changes, and recruitment records are lost when the service spins down, restarts, or redeploys. Use fictional demo data. If you need to retain an existing SQLite database, keep a verified backup and provision a paid Render service with a persistent disk before using the hosted app. Vercel Hobby is intended for eligible personal, non-commercial use. [Render Free](https://render.com/docs/free) · [Render persistent disks](https://render.com/docs/disks) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- After deployment, open `/api/v1/health` on the Render origin and on the Vercel production origin. Both should return `{"status":"ok"}`. Sign in through Vercel as each demo role in separate browser contexts, switch themes, open the recruitment pipeline or interview list, and sign out. In the browser network tab, check that the app calls Vercel’s `/api/v1` routes and that sign-in sets a Secure, HTTP-only session cookie on the Vercel domain. Use an isolated local database for the full workflow regression, including creation, updates, and hiring decisions.

## Known limitations

- Voice, Video, and Chat are simulations. Chat messages and media controls are local to the session interface.
- Live updates poll every five seconds in active tabs.
- SQLite persistence assumes a single backend instance. A single write transaction protects each task update, hiring decision, and scheduling conflict check.
