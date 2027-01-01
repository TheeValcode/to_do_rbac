# Todo RBAC

Role-based task management with a React/Tailwind frontend and Node/Express API.

## Development

```bash
npm install
cp server/.env.example server/.env
npm run db:init --workspace server
npm run dev
```

The frontend runs on `http://localhost:5173` and the API on `http://localhost:4000`.

`db:init` creates the SQLite file and applies every unapplied SQL file in `server/migrations`. Applied migration versions are tracked in `schema_migrations`, so the command is safe to run repeatedly. The API also runs the same migration check on startup.

Create a backup with `npm run db:backup --workspace server`. Restore a backup only while the API is stopped with `npm run db:restore --workspace server -- /absolute/path/to/backup.db`.

The first implementation includes the authenticated application shell, role-aware dashboards and task workflow, profile/password management, notifications, audit events, and a lightweight SQLite database initialized automatically by the API. The API currently uses a development demo session when `DEMO_MODE=true`; replace it with the production login/session provider before deployment.
