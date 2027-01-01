CREATE TABLE IF NOT EXISTS import_previews (id TEXT PRIMARY KEY, type TEXT NOT NULL, created_by_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, payload TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_import_previews_owner ON import_previews(created_by_id, expires_at);
