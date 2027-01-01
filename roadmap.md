# Todo RBAC — Development Roadmap

## Current status

The project has a working full-stack foundation with a React/Tailwind frontend, Node/Express backend, SQLite persistence, role-aware task workflows, and versioned database migrations.

## Implemented

### Application foundation

- React frontend with Tailwind CSS.
- Node.js and Express backend.
- SQLite database using `better-sqlite3`.
- Environment configuration through `server/.env`.
- Responsive desktop, tablet, and mobile layouts.
- Light and dark themes.

### Authentication and sessions

- Email/password authentication structure.
- Short-lived access token in an HttpOnly cookie.
- Rotating refresh tokens in an HttpOnly cookie.
- Refresh-token hashes stored in SQLite.
- Refresh-token rotation and logout revocation.
- First-login password flag supported in the user model.
- Profile page for personal details and password changes.

### Roles and permissions

- Super admin, admin, and content-provider roles.
- Server-side role authorization middleware.
- Super-admin-only task completion.
- Admin and super-admin task creation.
- Content-provider task execution and submission flow.
- Admin and super-admin user-management access.

### Tasks

- Dashboard metrics and recent activity.
- Task list with search and status views.
- Task creation.
- Task detail view.
- Task status workflow:

  `Draft → Assigned → In Progress → Submitted for Approval → Approved/Completed`

- Checklist items.
- Comments.
- Proof uploads for images, PDFs, MP4, and WebM files.
- 10 MB upload limit.
- File paths and metadata stored in SQLite.
- Files stored in configured folders.
- Recurring-task occurrence table and recurrence fields.

### Imports and reports

- CSV user-import endpoint.
- Super-admin Excel task-import endpoint.
- Duplicate and invalid-row reporting foundation.
- PDF task-report endpoint.

### User experience

- Role-aware dashboard navigation.
- Guided first-login walkthrough.
- In-app notifications view.
- Responsive profile, task, approval, report, and user-management screens.

### Database and migrations

- Versioned SQL migrations in `server/migrations`.
- `schema_migrations` tracking table.
- Transactional, repeat-safe migration execution.
- Automatic migration check when the API starts.
- Manual migration command:

  ```bash
  npm run db:init --workspace server
  ```

## Requested super-admin seed

The requested development seed credentials are:

```text
Email: superadmin123@gmail.com
Password: SuperAdmin123
```

The API startup and `db:init` command now seed this account from `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` in `server/.env`. Seeding is idempotent: it creates the account only when no super-admin exists, stores a bcrypt password hash, and never prints the password in logs. Production credentials should be supplied through deployment secrets rather than committed files.

## Remaining work

### Priority 1 — Make the core workflow production-ready

Priority 3 is now complete:

- Task assignment UI for content providers and line managers.
- Server-side task ownership and assignment enforcement.
- Correction flow from `Submitted for Approval` back to `In Progress` with an audit-preserved comment.
- Recurring occurrence generation for daily, weekly, monthly, and quarterly schedules.
- Custom interval recurrence configuration stored per task.
- Required-checklist validation before submission.
- In-app notifications for assignment, submission, approval, and correction events.
- Scheduled due-date reminders for tasks due within 24 hours.
- Occurrence API for occurrence-specific status and due-date history.

Priority 1 is complete. Task detail now includes occurrence-specific due dates and status controls for content providers and super admins.

### Priority 2 — Finish imports and user administration

The following items are now implemented:

- Downloadable CSV and Excel templates.
- Preview-before-import validation screens.
- Import-job tracking and downloadable PDF error reports.
- One-time password setup links instead of returning temporary passwords.
- Super-admin role changes and account deactivation controls.
- Import history and audit activity screens.

Remaining Priority 2 hardening:

1. Add production email delivery for setup links instead of returning them to the administrator response.

### Priority 3 — Complete reporting and auditability

The following items are now implemented:

- Filter-aware PDF report endpoint for status, assignee, creator, date range, and overdue tasks.
- Approval turnaround and content-provider performance metrics endpoint.
- Permission-aware audit filtering by action, actor, and date range.
- Asynchronous report jobs with pending, completed, and failed states.
- Report download endpoint for completed jobs.
- Reports-page filter controls, metrics, and report-job progress polling.
- Audit-log filters and pagination.

### Priority 4 — Security and reliability

Implemented:

- CSRF protection for cookie-authenticated mutation routes and origin validation for multipart uploads.
- Refresh, setup, and password-reset token cleanup.
- Password reset and account recovery endpoints.
- Secure proof-download authorization.
- SQLite backup and restore scripts.
- Render persistent-disk configuration with demo mode disabled.

Priority 4 is complete for the current release:

- Added role-policy tests for completion, execution, and assignment authorization.
- Added strict proof-file signature validation helpers for supported image, PDF, and video formats.
- Added SMTP-based security-link delivery for account setup and recovery configuration.

Before production launch, configure SMTP credentials and run the full integration test suite against a staging database.

### Priority 5 — Testing and deployment

1. Install dependencies and run the Vite production build.
2. Add backend integration tests using a temporary SQLite database.
3. Add frontend tests for login, task submission, approval, profile updates, and imports.
4. Add end-to-end tests for all three roles.
5. Add CI checks for syntax, migrations, tests, and frontend build.
6. Configure Vercel environment variables for the frontend API URL.
7. Configure Render environment variables, persistent storage, health checks, and startup commands.
8. Run a production smoke test with the seeded super admin.

## Recommended delivery order

1. Seed command and migration verification.
2. Complete task assignment, checklist validation, correction flow, and recurrence generation.
3. Complete user/task import screens and secure first-login onboarding.
4. Add notifications, audit UI, and filtered PDF reports.
5. Add security hardening and automated tests.
6. Deploy to staging, run smoke tests, then deploy to production.

## Definition of done

The project is ready for production when:

- All three roles can complete only their permitted actions.
- A content provider can execute a task, provide required checklist results and proof, and submit it.
- A super admin can review and complete the task.
- Recurring occurrences are generated and tracked in WAT.
- Imports validate rows before creation and provide error reports.
- Reports are downloadable as authorized PDFs.
- Profile, password, notification, audit, and walkthrough flows are complete.
- Migrations, tests, backups, persistent storage, and deployment configuration are verified.
- Demo mode is disabled in production.

