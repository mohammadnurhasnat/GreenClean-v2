-- First-party privacy-friendly visitor analytics for Green Clean Service CRM
CREATE TABLE IF NOT EXISTS analytics_sessions (
  session_id TEXT PRIMARY KEY,
  visitor_id TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en',
  device TEXT NOT NULL DEFAULT 'mobile',
  referrer TEXT,
  entry_path TEXT NOT NULL,
  last_path TEXT NOT NULL,
  exit_path TEXT,
  max_scroll INTEGER NOT NULL DEFAULT 0,
  pageviews INTEGER NOT NULL DEFAULT 1,
  clicks INTEGER NOT NULL DEFAULT 0,
  converted INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  last_seen_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_asess_last_seen ON analytics_sessions(last_seen_at DESC);
CREATE INDEX IF NOT EXISTS idx_asess_started ON analytics_sessions(started_at DESC);
CREATE INDEX IF NOT EXISTS idx_asess_exit ON analytics_sessions(exit_path);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  visitor_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('pageview', 'click', 'scroll', 'exit', 'form_start', 'booking_submit', 'track_search')),
  path TEXT NOT NULL,
  label TEXT,
  scroll_depth INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_aev_session ON analytics_events(session_id, id ASC);
CREATE INDEX IF NOT EXISTS idx_aev_type_path ON analytics_events(event_type, path);
CREATE INDEX IF NOT EXISTS idx_aev_created ON analytics_events(created_at DESC);
