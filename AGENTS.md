# Salarite Virtual HR + ATS

Build a professional dashboard for two roles. Employers create and assign HR tasks and monitor updates live. Virtual HR staff view their assignments, update status, progress, and notes, and schedule, reschedule, or cancel interviews. Interview modes are Voice, Video, and Chat, with simulated interfaces. The handoff requires a GitHub repository, README, demo credentials, and a working Render deployment.

## Engineering standards

- Keep `frontend/` and `backend/` separate. Use a modular monolith with FastAPI owning business logic and data. Keep the Next.js App Router frontend focused on presentation and API integration.
- Use React, strict TypeScript, Tailwind CSS, shadcn/ui, and Lucide React. Use TanStack Query for server state and React Hook Form with Zod for interactive forms. Prefer reusable, accessible components.
- Use Python type hints, Pydantic request and response schemas, SQLAlchemy 2.0, and SQLite. Keep feature boundaries explicit and put transaction and authorization rules in the relevant backend services. Track schema changes with migrations once persistence is introduced.
- Use versioned REST endpoints under `/api/v1`. Use consistent response schemas and HTTP status codes. Enforce JWT authentication, role permissions, and resource ownership on the backend.
- Read configuration from the environment. Commit examples with placeholders, and keep local environment files, databases, and secrets out of Git. Store password hashes and avoid logging sensitive data.
- Use Pytest for API and business rules and Playwright for browser workflows. Run frontend linting and type checks before handoff. Keep dependencies and infrastructure proportionate to the assignment.

Phase 1 covers documentation, local scaffolding, and health verification. Follow [the implementation plan](docs/IMPLEMENTATION_PLAN.md) for later phases and wait for authorization before starting them or publishing.
