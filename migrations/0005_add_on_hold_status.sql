-- Allow 'on_hold' status in bookings table by rebuilding with updated CHECK constraint
CREATE TABLE bookings_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'assigned', 'in_progress', 'on_hold', 'completed', 'cancelled')),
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
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  admin_note TEXT
);

INSERT INTO bookings_new (
  id, reference_code, status, lang, name, phone, phone_normalized,
  service, area, address, visit_date, time_slot, frequency,
  flat_size, package_name, promo_code, base_amount, discount_amount,
  estimated_total, note, client_ip, created_at, updated_at, admin_note
)
SELECT
  id, reference_code, status, lang, name, phone, phone_normalized,
  service, area, address, visit_date, time_slot, frequency,
  flat_size, package_name, promo_code, base_amount, discount_amount,
  estimated_total, note, client_ip, created_at, updated_at, admin_note
FROM bookings;

DROP TABLE bookings;
ALTER TABLE bookings_new RENAME TO bookings;

CREATE INDEX IF NOT EXISTS idx_bookings_ref ON bookings(reference_code);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(phone_normalized);
CREATE INDEX IF NOT EXISTS idx_bookings_created ON bookings(created_at DESC);
