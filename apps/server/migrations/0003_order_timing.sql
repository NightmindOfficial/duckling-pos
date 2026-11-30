-- Expression indexes keep active boards and cursor history inexpensive as archives grow.
CREATE INDEX IF NOT EXISTS orders_status ON orders(json_extract(data,'$.status'));
CREATE INDEX IF NOT EXISTS orders_updated ON orders(json_extract(data,'$.updatedAt'));
