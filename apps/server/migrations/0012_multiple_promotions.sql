ALTER TABLE promo_redemptions RENAME TO single_promo_redemptions;
CREATE TABLE promo_redemptions (
  order_id TEXT NOT NULL REFERENCES orders(id),
  promo_id TEXT NOT NULL REFERENCES promotions(id),
  PRIMARY KEY (order_id, promo_id)
);
INSERT INTO promo_redemptions SELECT order_id,promo_id FROM single_promo_redemptions;
DROP TABLE single_promo_redemptions;
CREATE INDEX promo_redemptions_by_promo ON promo_redemptions(promo_id);
