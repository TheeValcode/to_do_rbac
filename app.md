# Todo RBAC — Application Blueprint

## 1. Product summary

Todo RBAC is a responsive task-management application for organizations that need controlled task creation, execution, proof submission, and approval. It uses role-based access control (RBAC) to separate responsibility between super admins, admins, and content providers.

The application supports one-off and recurring tasks, checklist-based work, evidence uploads, in-app notifications, dashboards, audit history, bulk user creation, and bulk task creation from Excel.

## 2. Roles and permissions

| Capability | Super admin | Admin | Content provider |
|---|---:|---:|---:|
| View permitted tasks and dashboards | Yes | Yes | Yes |
| Create a task | Yes | Yes | No |
| Assign a task | Any task | Tasks they create | No |
| Execute an assigned task | Optional | Optional | Yes |
| Add comments, checklist results, and proof | Yes | Yes | Yes |
| Mark finished work as done (submit for approval) | Yes | Yes | Yes |
| Approve and mark completed | Yes | No | No |
| Reject work | No | No | No |
| Create users | Yes | Content-provider only | No |
| Change user roles | Yes | No | No |
| Bulk import users from CSV | Yes | Yes | No |
| Bulk import tasks from Excel | Yes | No | No |
| Manage users and roles | Yes | No | No |
| View audit history | Yes | Limited to permitted scope | Own task activity |

## 3. Core workflow

```text
Draft → Assigned → In Progress → Submitted for Approval → Approved/Completed
```

- A creator may save a task as a draft before assigning it.
- The creator or super admin assigns the task to a content provider.
- The content provider executes the task, completes its checklist, adds comments, and uploads or links proof.
- When finished, the content provider marks the task as done (submitting it for approval).
- The assigned line manager is an admin or super admin. Admins may review uploaded proof or return work for correction, but cannot complete the task; only a super admin can approve and mark it completed (or mark any non-completed task as completed directly).
- Once a task is marked as completed, comments, checklist updates, and new proof uploads are locked.
- There is no rejection status in the first release. If submitted work needs correction, the super admin or creator should return it to `In Progress` with a review comment. This transition should be confirmed during implementation review.

## 4. Task types

### One-off task

A task with one due date and one execution/approval cycle.

### Recurring task

A task with a frequency and recurring due dates. Each occurrence has its own execution status, comments, checklist results, proof, submission, approval, and audit trail. The parent task stores the recurring configuration.

Supported frequency options are daily, weekly, monthly, quarterly, and custom interval. All recurrence calculations and due dates use `Africa/Lagos` (WAT, UTC+1).

### Checklist task

A task can contain zero or more checklist items. Checklist items may be required or optional. Required items must be completed before submission.

## 5. Proof and task data

Each submission can contain:

- Text comments.
- Checklist responses and completion state.
- Image uploads.
- PDF uploads.
- Video uploads.
- External URLs.

The backend must validate file type, size, ownership, and upload status. Each uploaded file is saved to a configured application folder, such as `uploads/proof/`, while the file's relative path, original filename, MIME type, size, and metadata are saved to SQLite. Proof must remain associated with the relevant task occurrence and audit event. The maximum upload size is 10 MB per file.

## 6. Main application areas

### Authentication

- Email/password login.
- First-login password setup for content providers created by an admin or super admin.
- Password validation and secure password storage.
- Profile page where every user can view and update their permitted personal details and change their password.
- Email changes, if enabled, must require validation and confirmation.
- Logout and session expiration.
- Guided walkthrough after first successful login, with a replay option in the user menu.

### Dashboards

Each role receives a dedicated dashboard with role-appropriate data:

- Task counts by status.
- Pending approvals.
- Overdue tasks.
- Approved/completed tasks.
- Recent activity.
- Performance charts.

### Task management

- Create, edit, assign, view, and track tasks according to permissions.
- Search, filter, sort, and paginate task lists.
- Detail view with status timeline, comments, checklist, proof preview/download, assignee, creator, due dates, and audit history.
- Recurring-task configuration and occurrence history.

### User management

- Super admin: create users, assign any role, update roles, deactivate users, and manage user access.
- Admin: create content-provider users only.
- Bulk CSV import for super admins and admins, limited by role rules.
- Validation report for bulk imports.
- Every user can manage their own profile details and password from the profile page.
- Role changes and other privileged account changes remain restricted to the super admin.

### Bulk task import

- Super admin can download an Excel template.
- Super admin uploads a completed Excel file.
- All rows are validated before creation.
- Invalid rows and duplicate/unknown users are skipped and reported to the importing super admin.
- Valid rows are created and the result can be downloaded as an import report.

### Notifications

Notifications are in-app only. Events include assignment, submission for approval, approval/completion, review comments, due-date reminders, overdue status, user creation, and import completion/errors.

## 7. Technical architecture

### Frontend

- React.
- Tailwind CSS.
- TanStack Query for server state, caching, mutations, and synchronization.
- TanStack Router or the project’s selected React routing solution for protected routes.
- Responsive layouts for mobile, tablet, and desktop.
- Light and dark themes.

### Backend

- Node.js.
- Express.
- REST API with centralized validation, authorization middleware, error handling, logging, and request tracing.
- SQLite database.
- The backend uses a lightweight SQLite data-access layer with automatic table initialization.

### Deployment

- Frontend deployed to Vercel.
- Backend deployed to Render.
- SQLite stored on a persistent disk in production so the database file survives restarts and deployments.
- Uploaded files should be saved to configured folders on a persistent server disk, such as `uploads/proof/` and `uploads/imports/`. The database stores the relative file path; it must not store the binary file. The Render service must use persistent disk storage or another mounted persistent volume so files survive deployments and restarts.
- Use the SQLite data-access layer. Use secure, short-lived access sessions backed by HttpOnly, Secure cookies; refresh/session rotation should be handled server-side, with CSRF protection and strict CORS configuration for the Vercel frontend and Render API.

## 8. Suggested domain entities

- `User`
- `Role`
- `Task`
- `TaskOccurrence`
- `ChecklistItem`
- `ChecklistResponse`
- `TaskAssignment`
- `TaskSubmission`
- `ProofFile`
- `Comment`
- `Notification`
- `AuditLog`
- `ImportJob`
- `ImportRowError`

## 9. Security baseline

- Enforce authorization on the server for every protected operation.
- Never rely on hidden frontend controls as permission enforcement.
- Hash passwords using a modern password hashing algorithm.
- Validate all request bodies, query parameters, uploaded files, URLs, and import rows.
- Restrict proof-file access to authorized users.
- Record security-sensitive actions in the audit log.
- Apply rate limiting to authentication and import endpoints.
- Use secure cookies or short-lived tokens with refresh handling, based on the final deployment architecture.

