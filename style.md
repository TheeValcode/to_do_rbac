# Todo RBAC — UI Style Guide

## 1. Design direction

Use a calm, trustworthy productivity interface. The visual system should communicate control, clarity, and accountability without feeling heavy or overly corporate. The interface must remain usable for sensitive operational work in both light and dark mode.

## 2. Principles

- Make the next action obvious.
- Keep permissions visible through contextual actions and clear empty states.
- Use status, due dates, and ownership consistently throughout the product.
- Prefer readable density over decorative complexity.
- Preserve context during review: a reviewer should see task details, evidence, checklist, comments, and history in one flow.
- Use color as a supporting signal, never as the only way to communicate state.

## 3. Layout

### Desktop

- Left sidebar for primary navigation.
- Top bar for page title, notifications, theme toggle, and user menu.
- Main content area with a maximum readable width and flexible data tables.
- Dashboard cards followed by charts and recent activity.

### Tablet

- Collapsible sidebar.
- Two-column dashboard cards where space allows.
- Tables may scroll horizontally, but critical task information must remain visible.

### Mobile

- Compact top bar and slide-out navigation.
- Dashboard cards stack vertically.
- Task tables become cards or prioritized list rows.
- Filters open in a bottom sheet or modal.
- Primary actions remain reachable with one hand.

## 4. Navigation

Use role-aware navigation:

- Dashboard.
- Tasks.
- Approvals, where relevant.
- Reports.
- Notifications.
- Users, for super admins and permitted admin actions.
- Import, for users with import permissions.
- Settings/profile.

Do not show navigation items a user cannot access. Direct URL access must still be blocked by authorization.

## 5. Color and status

Use semantic tokens rather than hard-coded colors so the light and dark themes remain consistent.

Suggested semantic statuses:

| Status | Meaning | Suggested treatment |
|---|---|---|
| Draft | Not assigned or ready | Neutral gray |
| Assigned | Waiting to start | Blue |
| In Progress | Being executed | Violet or indigo |
| Submitted for Approval | Needs review | Amber |
| Approved/Completed | Finished | Green |
| Overdue | Needs attention | Red |

Status badges should include text and, where useful, an icon. Avoid using red for ordinary destructive actions and reserve it for errors, overdue work, or irreversible actions.

## 6. Typography

- Use a highly legible sans-serif font.
- Establish a clear hierarchy: page title, section title, card title, body, metadata, and helper text.
- Use tabular numerals for dashboard metrics where supported.
- Keep body text comfortable on mobile and avoid overly small metadata.
- Use sentence case for labels and actions.

## 7. Components

### Buttons

- Primary: one main action per view, such as `Create task`, `Submit for approval`, or `Approve and complete`.
- Secondary: supporting actions, such as `Save draft` or `Download template`.
- Tertiary: low-emphasis actions such as `Replay walkthrough`.
- Destructive: use only for clearly destructive operations and require confirmation.
- Every icon-only button needs an accessible label and tooltip.

### Forms

- Group fields by purpose: task details, assignment, schedule, checklist, and proof.
- Mark required fields clearly.
- Validate inline and summarize errors at the top of long forms.
- Preserve entered data when validation fails.
- Explain accepted file types and the 10 MB per-file limit before upload.

### Task status display

Show status in the task header, list row/card, dashboard metric, and timeline using the same label and semantic color. The detail view should show a horizontal stepper on desktop and a vertical timeline on mobile.

### Tables and lists

- Use sticky headers for long desktop tables.
- Keep the title, status, assignee, due date, and primary action visible.
- Provide loading, empty, error, and no-results states.
- Persist filter and sort choices during the current session.

### Evidence

Use a proof gallery/list with file type, filename or URL, uploader, upload date, and preview/download action. Video should have a clear media indicator and should not autoplay.

### Charts

Charts should answer practical questions: workload, completion trend, overdue volume, approval turnaround, and content-provider performance. Include a text summary or accessible data table for every chart.

## 8. Feedback and system states

- Use toast notifications for short-lived confirmations.
- Use inline messages for form errors and validation.
- Use confirmation dialogs for approval, role changes, and destructive actions.
- Show progress for uploads and imports.
- For imports, show created, skipped, and failed totals with a downloadable error report.
- Never leave a user uncertain whether a submission or upload succeeded.

## 9. Guided walkthrough

The first-login walkthrough should be short, skippable, and role-specific:

- Super admin: dashboard, task creation/import, approvals, and user management.
- Admin: dashboard, task creation/assignment, user creation/import, and review visibility.
- Content provider: assigned tasks, checklist/proof submission, notifications, and task history.

Provide `Skip`, `Back`, `Next`, and `Finish` controls, plus a way to replay the walkthrough from the user menu.

## 10. Accessibility

- Meet WCAG 2.1 AA as the target.
- Maintain visible keyboard focus.
- Use sufficient contrast in both themes.
- Ensure form fields have labels and useful error associations.
- Support keyboard navigation for menus, dialogs, tables, upload controls, and walkthrough steps.
- Do not rely on color alone for status, errors, or required fields.
- Respect reduced-motion preferences.

## 11. Tone and copy

Use direct, respectful, action-oriented language. Prefer `Submit for approval` over vague labels such as `Send`. Error messages should explain what happened and how to fix it. Avoid blaming the user.

Examples:

- `Required checklist items are incomplete.`
- `3 rows were skipped because the users were not found.`
- `Task submitted for approval.`
- `Only a super admin can approve and complete this task.`

