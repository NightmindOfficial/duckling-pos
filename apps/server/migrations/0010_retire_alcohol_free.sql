-- Retire the old live declaration without reversing its meaning or rewriting order snapshots.
WITH RECURSIVE
  retired AS (
    SELECT products.id, node.fullkey,
      row_number() OVER (PARTITION BY products.id ORDER BY node.id DESC) AS step
    FROM products, json_tree(products.data) AS node
    WHERE node.type = 'text' AND node.value = 'alcohol-free' AND node.path LIKE '%.tags'
  ),
  cleaned(id, step, data) AS (
    SELECT id, 0, data FROM products WHERE id IN (SELECT id FROM retired)
    UNION ALL
    SELECT cleaned.id, retired.step, json_remove(cleaned.data, retired.fullkey)
    FROM cleaned JOIN retired ON retired.id = cleaned.id AND retired.step = cleaned.step + 1
  )
UPDATE products
SET data = (SELECT data FROM cleaned WHERE cleaned.id = products.id ORDER BY step DESC LIMIT 1),
    version = version + 1
WHERE id IN (SELECT id FROM retired);
