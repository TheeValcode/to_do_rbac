CREATE TABLE IF NOT EXISTS task_occurrences (id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE, due_date TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'ASSIGNED', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(task_id, due_date));
CREATE INDEX IF NOT EXISTS idx_occurrences_due_date ON task_occurrences(due_date, status);
