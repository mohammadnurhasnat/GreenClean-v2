-- Green Clean Service D1 Schema
-- Run locally: npx wrangler d1 migrations apply green-clean-db --local

CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'assigned', 'in_progress', 'completed', 'cancelled')),
  lang TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'bn')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  service TEXT NOT NULL,
  area TEXT NOT NULL,
  address TEXT NOT NULL,
  visit_date TEXT NOT NULL,
  time_slot TEXT NOT NULL,
  frequency TEXT NOT NULL DEFAULT 'once' CHECK (frequency IN ('once', 'weekly', 'monthly')),
  flat_size TEXT,
  package_name TEXT,
  promo_code TEXT,
  base_amount INTEGER,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  estimated_total INTEGER,
  note TEXT,
  client_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_bookings_ref ON bookings(reference_code);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(phone_normalized);
CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('contact', 'office', 'career', 'sector')),
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'contacted', 'closed')),
  lang TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'bn')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  detail TEXT,
  message TEXT,
  source_path TEXT,
  client_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_inquiries_kind ON inquiries(kind);
CREATE INDEX IF NOT EXISTS idx_inquiries_phone ON inquiries(phone_normalized);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
