CREATE INDEX IF NOT EXISTS orders_created ON orders(json_extract(data,'$.createdAt'));
