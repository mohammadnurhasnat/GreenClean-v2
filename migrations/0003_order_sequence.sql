-- Sequential numeric order ID counter starting at 1000 (first booking gets 1000, then 1001, 1002, ...)
CREATE TABLE IF NOT EXISTS order_counters (
  name TEXT PRIMARY KEY,
  last_value INTEGER NOT NULL
);

INSERT OR IGNORE INTO order_counters (name, last_value) VALUES ('booking', 999);
