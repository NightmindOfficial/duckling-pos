import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

export const products = sqliteTable('products', {
  id: text('id').primaryKey(),
  data: text('data').notNull(),
  version: integer('version').notNull(),
});
export const categories = sqliteTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  sort: integer('sort').notNull(),
  color: text('color').notNull(),
  availability: text('availability').notNull().default('[]'),
  available: integer('available', { mode: 'boolean' }).notNull().default(true),
});
export const orders = sqliteTable('orders', {
  id: text('id').primaryKey(),
  number: integer('number').notNull().unique(),
  data: text('data').notNull(),
  trackingHash: text('tracking_hash').notNull().unique(),
});
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});
