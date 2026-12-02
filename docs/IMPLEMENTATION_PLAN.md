# Implementation plan

## Architecture

Use one repository with two deployable applications. FastAPI owns validation, authorization, and persistence. Its authentication, task, interview, and dashboard routers share settings and request-scoped SQLAlchemy 2.0 sessions. Next.js relays allowlisted business API routes under the browser's origin and forwards cookies, Set-Cookie responses, and Origin headers.

SQLite uses a five-second busy timeout and enables foreign keys on every connection. Reads use a consistent snapshot. Writes acquire a SQLite write lock before reading mutable state and commit before FastAPI sends a success response. This keeps tasks and candidate stage changes atomic with their histories and serializes interview conflict checks. The v1-to-v2 migration creates the recruitment tables and adds nullable association and feedback columns with `ALTER TABLE`. It advances `user_version` inside the same transaction. Existing SQLite tables and rows are preserved. [SQLite ALTER TABLE](https://www.sqlite.org/lang_altertable.html)

Store timestamps in UTC and return timezone-aware ISO 8601 timestamps. Mutating requests accept timezone-aware dates. Vercel runs Next.js and its server-side API proxy, which uses HTTPS to reach one native Python FastAPI instance on Render. Render Free can use a disposable SQLite file and recreate the fictional demo on startup. Keeping data across restarts requires a paid Render service with `DATABASE_PATH` on a persistent disk. Supply `JWT_SECRET`, `AUTH_COOKIE_SECURE=true`, and the exact deployment origins through Render environment settings. [Render Free](https://render.com/docs/free) · [Render persistent disks](https://render.com/docs/disks)

## Database schema

| Table | Columns and constraints |
| --- | --- |
| `users` | `id` PK, normalized unique `email`, `name`, Argon2id `password_hash`, `role` (employer or virtual_hr), `created_at` |
| `employer_hr_memberships` | Composite PK (`employer_id`, `virtual_hr_id`), both FKs to users. Membership authorizes task assignment and interview scheduling. |
| `tasks` | `id` PK, `employer_id` and `assignee_id` (composite FK to membership), `title`, `description`, `priority` (low, medium, high, urgent), `status` (pending, in_progress, completed, cancelled), `progress` (0–100), nullable `due_at`, `created_at`, `updated_at`. Pending requires 0% and completed requires 100%. |
| `task_updates` | `id` PK, `task_id` FK to tasks, `author_id` FK to users, nullable `previous_status` and `previous_progress` for creation events, resulting `status` and `progress`, nullable `note`, and `created_at`. |
| `interviews` | `id` PK, `employer_id` and `scheduled_by_id` (composite FK to membership), nullable `task_id` (composite FK ensures the same employer and assignee), `candidate_name`, `candidate_email`, `job_title`, `starts_at`, `ends_at`, `duration_minutes` (1–480), `mode` (voice, video, chat), `status` (scheduled, in_progress, completed, cancelled), `created_at`, `updated_at`. A partial unique index allows one in-progress session per scheduler. |
| `demo_seeds` | `version` PK and `created_at`. Tracks the sample dataset seeded in the same transaction. |

Task lists are indexed by owner or assignee and update time. Task updates are indexed by task and creation time. Interviews are indexed by scheduler or employer and start time, and by related task. Candidate details are stored on each interview. Overlap checks compare scheduled and in-progress slots for the same scheduler across employers. Adjacent slots are allowed.

## API contracts

Paths are relative to `/api/v1`. FastAPI documents request and response schemas at `/docs`.

| Method and path | Access | Contract |
| --- | --- | --- |
| `GET /health` | Public | Returns 200 and `{"status":"ok"}`. |
| `POST /auth/login` | Public | Accepts email and password. Returns the public user profile and sets the HTTP-only, SameSite=Lax session cookie. |
| `GET /auth/me` | Signed in | Returns the signed-in user's profile. |
| `POST /auth/logout` | Signed in | Clears the session cookie and returns 204. |
| `GET /assignees` | Employer | Lists eligible Virtual HR assignees. |
| `GET /employers` | Virtual HR | Lists the employers the user can schedule for. |
| `GET /tasks` | Both roles | Lists scoped tasks. Supports `status`, `priority`, and `q` over title and description. |
| `GET /tasks/{id}` | Owner or assignee | Returns one task. |
| `GET /tasks/{id}/updates` | Owner or assignee | Lists task history, newest first. |
| `POST /tasks` | Employer | Creates a pending task at 0% and returns 201. |
| `PATCH /tasks/{id}/metadata` | Owning employer | Edits title, description, priority, or due date while a task is open. |
| `PATCH /tasks/{id}` | Assigned Virtual HR | Accepts status, progress, and an optional note. Starts pending tasks and completes in-progress tasks at 100%. |
| `POST /tasks/{id}/cancel` | Owning employer | Cancels a pending or in-progress task and retains its progress. |
| `GET /interviews`, `GET /interviews/{id}` | Owning employer or scheduling Virtual HR | Lists or returns scoped interviews. The list supports `status`. |
| `POST /interviews` | Virtual HR | Accepts employer ID, candidate details, a future start time, duration, mode, and an optional related task. Returns 201. |
| `PATCH /interviews/{id}` | Scheduling Virtual HR | Changes the start, duration, or mode while the interview is scheduled. |
| `POST /interviews/{id}/start` | Scheduling Virtual HR | Starts a scheduled simulated session. |
| `POST /interviews/{id}/complete` | Scheduling Virtual HR | Completes an in-progress simulated session. |
| `POST /interviews/{id}/cancel` | Scheduling Virtual HR | Cancels a scheduled or in-progress interview. |
| `GET /dashboard/summary` | Both roles | Returns counts by task status, upcoming interview count and the next five bookings, plus up to ten recent task updates. Scope is based on the signed-in user's role and ID. |

List endpoints return `items`, `total`, `limit`, and `offset`, with a maximum page size of 100. Validation, access, and conflict errors use a `detail` field. Responses use 401 for invalid sessions, 403 for disallowed roles or origins, 404 for absent or out-of-scope resources, 409 for conflicts and invalid state changes, 422 for invalid data, and 503 for a busy SQLite database. JWTs are signed with HS256 and validated for signature, issuer, audience, expiry, and subject. Roles are read from SQLite. Cookie-authenticated writes require an allowed Origin.

The dashboard and business APIs return `Cache-Control: no-store`. TanStack Query polls dashboard summaries, employer tasks and task history, and relevant interview data every five seconds in active tabs. Queries refetch when stale on focus and invalidate after relevant mutations. Existing data stays visible during a background refresh failure and the workspace shows when synchronization last succeeded.

## Frontend routes

| Route | Screen |
| --- | --- |
| `/` | Checks the session and redirects to the role's overview or sign-in. |
| `/login` | Demo account sign-in |
| `/employer`, `/hr` | Role-specific overview |
| `/employer/tasks` | Task list, creation, assignment, and progress monitoring |
| `/employer/tasks/[id]` | Task details, metadata edits, cancellation, progress, and history |
| `/hr/tasks` | Assigned task list |
| `/hr/tasks/[id]` | Task details, history, and start, progress, and completion controls |
| `/employer/interviews` | Read-only interview schedule and session status |
| `/hr/interviews` | Interview list and schedule, reschedule, and cancel forms |
| `/hr/interviews/[id]/call` | Simulated Voice, Video, or Chat session using the interview's selected mode |
| `/employer/activity`, `/hr/activity` | Up to ten recent task updates from the role-scoped dashboard response |
| `/{employer,hr}/job-openings`, `/{employer,hr}/job-openings/[id]` | Openings, stage counts, and scoped recruitment tasks |
| `/{employer,hr}/candidates`, `/{employer,hr}/candidates/[id]` | Candidate search, application records, activity, and interviews |
| `/{employer,hr}/pipeline` | Filterable six-stage board with per-column pagination |

React Hook Form and Zod validate interactive forms, with authoritative validation and authorization in FastAPI. Protected layouts resolve the session through `GET /auth/me` before rendering any private content. This supports the existing cookie path of `/api/v1`. Query keys include the user's role and ID. Sign-out and account changes clear private cache entries. The browser keeps simulated media controls and chat messages local, while Start and End update the FastAPI interview lifecycle.

## Applicant tracking

- `job_openings` owns the job title, department, description, employment type, status, employer, and timestamps. `candidates` owns the opening reference, employer, name and email, optional phone, experience, skills, source and notes, stage, creator, and timestamps. A composite foreign key enforces opening ownership and a unique constraint prevents repeating a normalized email within an opening. `candidate_stage_history` records actor, previous and resulting stage, note, and timestamp.
- `tasks.job_opening_id` and `interviews.candidate_id` are nullable. The write APIs check same-employer ownership before setting these links. Interview snapshots keep their existing name, email, and title fields. `interviews.feedback` holds one editable feedback note by the scheduling Virtual HR user after completion. Historic unlinked interviews remain available.
- The flow advances Applied → Screening → Shortlisted → Interviewing. Screening, Shortlisted, and Interviewing can each move back one step for corrections. Employers can reject any non-final application or select an Interviewing candidate. Either final decision requires a note and locks further stage changes. Closing an opening blocks new applications. Existing applications can still progress.
- Booking a linked candidate is allowed from Shortlisted or Interviewing. Booking moves Shortlisted to Interviewing in the booking transaction, after checking availability. Cancelling or completing an interview leaves the stage as it was. Task status follows its existing lifecycle independently. Candidate interview history uses the same employer and scheduler visibility as the interview list.
- Role-and-account scoped queries poll ATS data and dashboard counts every five seconds in active tabs. The dashboard includes the five newest candidate stage events alongside its existing task activity.

| Method and path relative to `/api/v1` | Purpose |
| --- | --- |
| `GET /job-openings`, `GET /job-openings/{id}` | Scoped opening list and opening detail with counts by stage |
| `POST /job-openings`, `PATCH /job-openings/{id}`, `POST /job-openings/{id}/close` | Employer-only opening management |
| `GET /candidates`, `GET /candidates/{id}` | Scoped list and detail. Filters include `q`, `employer_id`, `job_opening_id`, and `stage`. Detail includes allowed stage actions. |
| `POST /candidates`, `PATCH /candidates/{id}` | Candidate creation and metadata updates by either authorized role |
| `POST /candidates/{id}/stage` | Authorized stage transition and atomic history entry |
| `GET /candidates/{id}/history`, `GET /candidates/{id}/interviews` | Paginated application history and linked interviews |
| `PATCH /interviews/{id}/feedback` | Scheduling Virtual HR records feedback on a completed interview |

The existing interview creation endpoint accepts an optional `candidate_id` and retrieves the name, email, and title from the authorized application when a link is provided. The existing task APIs accept `job_opening_id` for creation, metadata, and list filtering. Dashboard summaries add `candidate_counts` and `recent_candidate_activity`.

## Prototype brand

The public Salarite site uses a charcoal serif wordmark with a pastel underline. Its employer stylesheet uses muted violet `#6571AB` for filled buttons with white text, alongside outlined alternatives and compact 4–5 px corners. The homepage stylesheet uses deeper violet `#554994` for its accent. The published pages use Open Sans for body copy, with Roboto classes on the homepage and labelled, bordered controls on the employer sign-in page. [Wordmark](https://salarite.com/img/logo.png) · [Employer stylesheet](https://salarite.com/css/style_employer.css) · [Homepage stylesheet](https://salarite.com/css/style-jobseeker.css?v=0.1) · [Employer sign-in](https://salarite.com/employer-login/)

The prototype bundles the wordmark locally and defines the two brand accents as CSS tokens. It keeps Geist, the slate canvas, and 8–12 px corners for the dashboard. Workspace copy uses the site's hiring terminology, including Virtual HR, candidates, and shortlisting. The visible internship prototype label distinguishes the assignment, and the workspace uses only the local API and fictional seeded records. [Employer site](https://salarite.com/employer/)

## Phases

1. Complete the scaffold and verify health directly and through Next.js.
2. Implement and verify the backend for authentication, memberships, tasks, interview scheduling and simulated sessions, dashboard summaries, and demo data.
3. Build the business pages and role-scoped layouts. Connect authentication, task management, interview screens, and automatic polling to the API.
4. Cover the core and applicant tracking browser workflows with Playwright.
5. Package both services for optional local Docker use, verify the local handoff, and configure GitHub Actions. See the [Docker quick start](../README.md#docker-quick-start).
6. Deploy the frontend on Vercel and the native Python backend on Render, then smoke-test the live app after authorization. See the [deployment guide](../README.md#deploy-on-vercel-and-render).
