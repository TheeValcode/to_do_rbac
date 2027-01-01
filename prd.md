# Todo RBAC — Product Requirements Document

## 1. Document status

Draft for review.

## 2. Product objective

Provide a single, auditable workflow for assigning operational tasks, collecting verifiable evidence from content providers, and controlling final completion through role-based approval.

## 3. Goals

- Make task ownership and approval responsibility clear.
- Allow content providers to submit structured work and proof.
- Give each role a focused dashboard.
- Support recurring operational work without losing occurrence history.
- Reduce manual setup through CSV user import and Excel task import.
- Provide reliable search, reporting, notifications, and auditability.
- Work well on mobile, tablet, and desktop.

## 4. Non-goals for the first release

- Multi-organization or multi-tenant support.
- Email, SMS, or push notifications.
- Content-provider task rejection controls.
- Admin approval/completion authority.
- Native mobile applications.

## 5. Users and roles

### Super admin

The highest-privilege user. Can create and assign tasks, approve and mark tasks completed, manage users, change roles, import tasks from Excel, import users from CSV, view dashboards, and access reports and audit records.

### Admin

Can create and assign tasks, create content-provider users, review submitted work, view permitted dashboard data, import content-provider users from CSV, and access reports permitted by the system. Cannot change roles or approve/complete tasks.

### Content provider

Can view assigned tasks, execute tasks, complete checklists, add comments, submit proof, and submit work for approval. Cannot create or assign tasks, approve work, reject work, manage users, or change roles.

## 6. Functional requirements

### FR-1 Authentication and onboarding

1. Users log in with email and password.
2. Admins and super admins create users; admins can create only content providers.
3. A newly created content provider must set a password on first login.
4. The password setup flow must validate password requirements and confirmation.
5. All login, account, and password fields must be validated with useful error messages.
6. A guided walkthrough is shown after the first successful login.
7. Users can replay the walkthrough later.
8. Every authenticated user has a profile page.
9. Users can view and update their permitted personal details from the profile page.
10. Users can change their password by providing their current password and a valid new password, except during the mandatory first-login password setup.
11. Password changes must invalidate or rotate active sessions according to the selected session policy.
12. Role changes, account deactivation, and other privileged account fields cannot be changed from the self-service profile page.

### FR-2 User profile management

1. The profile page must show the user’s name, email, role, account status, and other approved profile fields.
2. Users may edit only fields designated as self-service fields.
3. Email changes, if enabled, must be validated and confirmed before taking effect.
4. Password changes must enforce the application’s password policy and provide clear validation messages.
5. Successful profile and password changes must create an audit-log entry.
6. The profile page must be available in light and dark themes and work across mobile, tablet, and desktop.

### FR-3 Role-based authorization

1. The API must enforce role permissions server-side.
2. The frontend must hide or disable actions the current user cannot perform.
3. Only the super admin can change a user’s role.
4. Admins may create users only with the content-provider role.
5. Only the task creator or a super admin can assign a task.
6. Only a super admin can approve and mark a task completed.

### FR-4 Task creation and assignment

1. Admins and super admins can create a task.
2. A task must include a title, description, creator, status, and assignment state.
3. A task may include priority, category, due date, checklist, recurrence, and line manager.
4. The creator can save a draft and later assign it.
5. Assignment must identify the content provider and reviewing line manager.
6. The line manager must be an admin or super admin.
7. The creator or super admin can change assignment before submission, subject to audit logging.

### FR-5 Task execution and submission

1. Assigned content providers can start a task, changing it to `In Progress`.
2. Content providers can add comments.
3. Content providers can complete checklist items.
4. Required checklist items must be complete before submission.
5. Content providers can upload image, PDF, or video proof and provide URL proof. Each file must be no larger than 10 MB.
6. Uploaded files must be saved to a configured server folder. The database must store the relative file path and file metadata, not the binary content.
6. Content providers can submit completed work for approval.
7. Submitted work changes to `Submitted for Approval`.
8. A submission must preserve the submitted checklist state, comments, and proof references.
9. Content providers cannot reject tasks.

### FR-6 Approval and completion

1. An admin or super admin may review submitted work.
2. Only a super admin can approve and mark the task `Approved/Completed`.
3. Approval must record the approver and timestamp.
4. The approval action must be recorded in the audit log.
5. The product must provide a controlled way to return work for correction without deleting the submission history. Final behavior should be confirmed in review.

### FR-7 Recurring tasks

1. A task may be configured with a daily, weekly, monthly, quarterly, or custom-interval recurrence schedule.
2. Each due date creates or exposes a distinct task occurrence.
3. Content providers can submit proof for every due occurrence.
4. Each occurrence has an independent status and approval history.
5. The parent task shows occurrence history and completion trends.
6. Overdue calculations apply to open occurrences, not completed occurrences.
7. All recurrence calculations and due dates use `Africa/Lagos` (WAT, UTC+1).

### FR-8 Dashboards and reporting

Each role-specific dashboard must show the data the role is authorized to see:

- Total task counts by status.
- Pending approvals.
- Overdue tasks.
- Approved/completed tasks.
- Recent activity.
- Performance metrics with charts.
- Downloadable reports.

Reports must respect the same authorization rules as the application, support useful date/status/user filters, and be downloadable as PDF files.

### FR-9 Search, filtering, and sorting

Task lists must support:

- Keyword search.
- Status filter.
- Assignee filter.
- Creator filter.
- Priority/category filter.
- Due-date and overdue filters.
- Recurring/one-off filter.
- Sort by due date, created date, priority, status, and title.

### FR-10 User import

1. Super admins and admins can upload a CSV of users.
2. Admin imports may create only content providers.
3. Super admin imports may create users with permitted roles.
4. Every row must be validated before creation.
5. Invalid rows must not be created and must appear in an error report.
6. Duplicate emails and invalid role values must be reported.
7. The importer must show a summary of created, skipped, and failed rows.

### FR-11 Excel task import

1. Super admins can download a task-import template.
2. The template must document required and optional columns and include an example row.
3. The system must validate all rows before creating tasks.
4. Rows with invalid data, duplicate records, or invalid/unknown users are skipped.
5. The super admin receives an import summary and downloadable PDF error report.
6. Valid rows are created only after validation completes.

### FR-12 Notifications

The system must create in-app notifications for assignment, submission, approval/completion, review comments or return-for-correction, approaching due dates, overdue tasks, and import results. Users must be able to mark notifications as read.

### FR-13 Audit log

The audit log must record at least task creation, edits, assignment changes, status changes, comments, proof uploads/removals, submissions, approvals, role changes, user creation, and import actions. Each record should include actor, action, target, timestamp, and relevant before/after values where applicable.

## 7. Acceptance criteria

- A content provider cannot access task creation, role management, or approval actions through the UI or API.
- An admin cannot approve or complete a task through the UI or API.
- A super admin can create, assign, approve, and complete tasks.
- Required checklist items block submission until complete.
- A submission can contain comments and image/PDF/video/URL proof, with a maximum of 10 MB per uploaded file.
- A recurring task stores separate evidence and approval state for each occurrence.
- Bulk imports validate all rows and show created/skipped/error totals.
- Invalid and duplicate import rows are skipped without preventing valid rows from being created.
- Dashboard metrics and reports honor role permissions.
- The application is usable at mobile, tablet, and desktop breakpoints.
- Light and dark themes are available.
- Every user can access a profile page and update permitted details or their password.
- Password changes are validated, securely processed, and audited.
- Sensitive actions appear in the audit log.

## 8. Operational and quality requirements

- Responsive frontend deployed to Vercel.
- Node/Express backend deployed to Render.
- SQLite persistence, with uploaded files stored in configured server folders and their relative paths stored in the database.
- Secure password hashing and protected file access.
- Centralized API validation and error handling.
- Automated tests for authorization, task workflow, imports, recurrence, and critical UI flows.
- Production logs and health checks for the backend.

## 9. Open decisions for review

All product decisions are resolved for this draft; only the exact approved MIME-type allowlist remains an implementation detail:

1. Submitted work that needs correction returns to `In Progress`; the review comment and original submission remain in the audit history. Content providers still cannot reject tasks.
2. Recurrence supports daily, weekly, monthly, quarterly, and custom intervals. The application timezone is `Africa/Lagos` (WAT, UTC+1).
3. Files are stored in configured folders on persistent server storage. SQLite stores each file's relative path and metadata.
4. The maximum upload size is 10 MB per file. Initial supported upload types are images, PDF, and video; the implementation should explicitly define the approved MIME types.
5. Reports and import error reports are downloadable as PDF.
6. The backend uses a lightweight SQLite data-access layer with automatic table initialization. For authentication, use secure, short-lived sessions in HttpOnly and Secure cookies, with server-side refresh/session rotation, CSRF protection, and strict CORS configuration. This means the browser does not receive or persist a readable authentication token in JavaScript; the API validates the cookie on protected requests. The session store and its expiry policy should be implemented through the backend/database layer.

