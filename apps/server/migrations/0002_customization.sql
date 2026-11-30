ALTER TABLE categories ADD COLUMN color TEXT NOT NULL DEFAULT '#e4ebd9';
ALTER TABLE users ADD COLUMN username_key TEXT;
CREATE UNIQUE INDEX users_username_key ON users(username_key);
ALTER TABLE users ADD COLUMN pin_hash TEXT;
ALTER TABLE users ADD COLUMN pin_lookup TEXT;
CREATE UNIQUE INDEX users_pin_lookup ON users(pin_lookup);
CREATE TABLE order_edits (
  order_id TEXT PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
  lease_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE login_attempts (address TEXT PRIMARY KEY, failures INTEGER NOT NULL, blocked_until INTEGER NOT NULL);
