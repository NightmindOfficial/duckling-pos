ALTER TABLE sessions ADD COLUMN last_active_at TEXT;
UPDATE sessions SET last_active_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE kind='guest';
