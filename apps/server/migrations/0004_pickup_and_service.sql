ALTER TABLE invitations ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE invitations ADD COLUMN pickup_prefix TEXT;
ALTER TABLE invitations ADD COLUMN order_count INTEGER NOT NULL DEFAULT 0;
UPDATE invitations SET order_count=(SELECT count(DISTINCT order_id) FROM idempotency WHERE scope=invitations.id);
UPDATE products SET data=json_remove(data,'$.preparationSeconds');
CREATE UNIQUE INDEX orders_order_number ON orders(json_extract(data,'$.orderNumber'));
CREATE UNIQUE INDEX orders_active_pickup ON orders(json_extract(data,'$.pickupKey')) WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing','ready');
