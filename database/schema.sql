-- Run each statement once in your Cloudflare D1 console.
CREATE TABLE IF NOT EXISTS orders (
  code TEXT PRIMARY KEY,
  request_key TEXT NOT NULL UNIQUE,
  payload_hash TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  items_json TEXT NOT NULL CHECK (json_valid(items_json)),
  total_toman INTEGER NOT NULL CHECK (total_toman > 0),
  status TEXT NOT NULL DEFAULT 'requested' CHECK(status IN ('requested','confirmed','cancelled','fulfilled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS orders_phone_time ON orders(phone, created_at);
