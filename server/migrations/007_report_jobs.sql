CREATE TABLE IF NOT EXISTS report_jobs (id TEXT PRIMARY KEY, created_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, filters TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'PENDING', file_path TEXT, error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT);
CREATE INDEX IF NOT EXISTS idx_report_jobs_owner ON report_jobs(created_by_id, created_at);
