-- Účty do administrace a CRM (přihlášení e-mailem a heslem místo GitHubu)
CREATE TABLE IF NOT EXISTS uzivatele (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  email_lower TEXT NOT NULL UNIQUE,
  jmeno TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Spravce',
  crm_osoba TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  password_changed_at INTEGER NOT NULL,
  must_change_password INTEGER NOT NULL DEFAULT 1,
  blocked INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER,
  last_seen_at INTEGER
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  user_agent TEXT NOT NULL DEFAULT '',
  csrf_token TEXT NOT NULL,
  zustat INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS session_user ON session (user_id);
CREATE INDEX IF NOT EXISTS session_expires ON session (expires_at);

CREATE TABLE IF NOT EXISTS bezpecnostni_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  typ TEXT NOT NULL,
  ip TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS bezpecnostni_log_ip ON bezpecnostni_log (typ, ip, created_at);
CREATE INDEX IF NOT EXISTS bezpecnostni_log_detail ON bezpecnostni_log (typ, detail, created_at);
CREATE INDEX IF NOT EXISTS bezpecnostni_log_created ON bezpecnostni_log (created_at);
