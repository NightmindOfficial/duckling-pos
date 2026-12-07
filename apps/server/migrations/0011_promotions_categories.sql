ALTER TABLE categories ADD COLUMN available INTEGER NOT NULL DEFAULT 1;
CREATE TABLE promotions (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  data TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE promo_redemptions (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  promo_id TEXT NOT NULL REFERENCES promotions(id)
);
CREATE INDEX promo_redemptions_by_promo ON promo_redemptions(promo_id);
