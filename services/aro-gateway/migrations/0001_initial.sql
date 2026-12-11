-- Opaque OIDC subject only. No provider API keys, prompts or response bodies.
CREATE TABLE IF NOT EXISTS usage_daily (
  subject TEXT NOT NULL,
  day_utc TEXT NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('requests', 'ai')),
  used INTEGER NOT NULL CHECK(used >= 0),
  PRIMARY KEY (subject, day_utc, scope)
) WITHOUT ROWID;
