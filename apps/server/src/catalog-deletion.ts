import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { admin } from './auth.js';
import { requireThat } from './errors.js';
import type { Store } from './db.js';

const productVersion = Type.Object(
  { id: Type.String(), version: Type.Integer({ minimum: 1 }) },
  { additionalProperties: false },
);
export function registerCatalogDeletion(
  app: FastifyInstance,
  store: Store,
  prefix: string,
  changed: () => void,
) {
  app.delete(
    `${prefix}/admin/products/:id`,
    {
      schema: {
        body: Type.Object(
          { version: Type.Integer({ minimum: 1 }) },
          { additionalProperties: false },
        ),
      },
    },
    async (req) => {
      const user = admin(req),
        id = (req.params as { id: string }).id;
      const { version } = req.body as { version: number };
      store.sqlite.transaction(() => {
        const current = store.products().find((product) => product.id === id);
        requireThat(current, 404, 'PRODUCT_NOT_FOUND', 'Product not found.');
        requireThat(
          current.version === version,
          409,
          'CATALOG_CHANGED',
          'The menu has changed. Please refresh before deleting.',
        );
        store.sqlite.prepare('DELETE FROM products WHERE id=?').run(id);
        store.audit(user.username!, 'product.deleted', id);
      })();
      changed();
      return { ok: true };
    },
  );
  app.delete(
    `${prefix}/admin/categories/:id`,
    {
      schema: {
        body: Type.Object(
          { products: Type.Optional(Type.Array(productVersion, { maxItems: 5000 })) },
          { additionalProperties: false },
        ),
      },
    },
    async (req) => {
      const user = admin(req),
        id = (req.params as { id: string }).id;
      const expected = (req.body as { products?: { id: string; version: number }[] }).products;
      store.sqlite.transaction(() => {
        requireThat(
          store.categories().some((category) => category.id === id),
          404,
          'CATEGORY_NOT_FOUND',
          'Category not found.',
        );
        const products = store.products().filter((product) => product.categoryId === id);
        requireThat(
          !products.length || expected !== undefined,
          409,
          'CATEGORY_NOT_EMPTY',
          'Confirm deletion of all products in this category.',
        );
        requireThat(
          !expected ||
            (expected.length === products.length &&
              new Set(expected.map((p) => p.id)).size === expected.length &&
              products.every((product) =>
                expected.some((p) => p.id === product.id && p.version === product.version),
              )),
          409,
          'CATALOG_CHANGED',
          'The category contents changed. Please refresh before deleting.',
        );
        for (const product of products) {
          store.sqlite.prepare('DELETE FROM products WHERE id=?').run(product.id);
          store.audit(user.username!, 'product.deleted', product.id);
        }
        store.sqlite.prepare('DELETE FROM categories WHERE id=?').run(id);
        store.audit(user.username!, 'category.deleted', id);
      })();
      changed();
      return { ok: true };
    },
  );
}
