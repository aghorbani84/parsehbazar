-- ADDITIVE migration. Keep v1 orders. Apply AFTER database/schema.sql.
CREATE TABLE IF NOT EXISTS store_inventory (
  sku TEXT PRIMARY KEY,
  quantity INTEGER NOT NULL CHECK (typeof(quantity)='integer' AND quantity>=0)
);
CREATE TABLE IF NOT EXISTS sales (
  code TEXT PRIMARY KEY, request_key TEXT NOT NULL UNIQUE, payload_hash TEXT NOT NULL,
  customer_name TEXT NOT NULL, phone TEXT NOT NULL, city TEXT NOT NULL,
  address TEXT NOT NULL, postal_code TEXT NOT NULL,
  items_json TEXT NOT NULL CHECK(json_valid(items_json)), subtotal_toman INTEGER NOT NULL CHECK(subtotal_toman>0),
  shipping_toman INTEGER NOT NULL CHECK(shipping_toman>=0), total_toman INTEGER NOT NULL CHECK(total_toman=subtotal_toman+shipping_toman),
  payment_method TEXT NOT NULL DEFAULT 'cod' CHECK(payment_method='cod'),
  status TEXT NOT NULL DEFAULT 'placed' CHECK(status IN ('placed','packed','dispatched','delivered','cancelled')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS sales_phone_time ON sales(phone,created_at);
CREATE TRIGGER IF NOT EXISTS sales_reserve_stock AFTER INSERT ON sales BEGIN
  SELECT CASE WHEN EXISTS (SELECT 1 FROM json_each(NEW.items_json) j LEFT JOIN store_inventory i ON i.sku=json_extract(j.value,'$.id') WHERE i.sku IS NULL OR i.quantity<json_extract(j.value,'$.qty')) THEN RAISE(ABORT,'OUT_OF_STOCK') END;
  UPDATE store_inventory SET quantity=quantity-(SELECT json_extract(j.value,'$.qty') FROM json_each(NEW.items_json) j WHERE json_extract(j.value,'$.id')=sku) WHERE sku IN (SELECT json_extract(value,'$.id') FROM json_each(NEW.items_json));
END;
CREATE TRIGGER IF NOT EXISTS sales_restore_cancelled AFTER UPDATE OF status ON sales WHEN OLD.status!='cancelled' AND NEW.status='cancelled' BEGIN
  UPDATE store_inventory SET quantity=quantity+(SELECT json_extract(j.value,'$.qty') FROM json_each(OLD.items_json) j WHERE json_extract(j.value,'$.id')=sku) WHERE sku IN (SELECT json_extract(value,'$.id') FROM json_each(OLD.items_json));
END;
CREATE TRIGGER IF NOT EXISTS sales_no_reopen BEFORE UPDATE OF status ON sales WHEN OLD.status='cancelled' AND NEW.status!='cancelled' BEGIN
  SELECT RAISE(ABORT,'CANCELLED_ORDER_IS_FINAL');
END;
