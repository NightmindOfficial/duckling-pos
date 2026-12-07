import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Category, Order, Product, Settings } from '@duckling/contracts';
import * as schema from './schema.js';
import { legacyIdentifiers } from './pickup.js';
import { defaultSettings } from '@duckling/contracts';
export { defaultSettings } from '@duckling/contracts';

export class Store {
  readonly sqlite: Database.Database;
  readonly orm;
  constructor(readonly dir: string) {
    mkdirSync(dir, { recursive: true });
    this.sqlite = new Database(path.join(dir, 'duckling.db'));
    this.sqlite.pragma('journal_mode = WAL');
    this.sqlite.pragma('foreign_keys = ON');
    this.sqlite.pragma('busy_timeout = 5000');
    this.sqlite.function('unicode_fold', { deterministic: true }, (value) =>
      typeof value === 'string' ? value.normalize('NFKC').toLocaleLowerCase('und') : '',
    );
    this.orm = drizzle(this.sqlite, { schema });
  }
  async migrate() {
    this.sqlite.exec(
      'CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)',
    );
    const existingSchema = !!this.sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT IN ('migrations','sqlite_sequence') LIMIT 1",
      )
      .get();
    const migrationDir = fileURLToPath(new URL('../migrations/', import.meta.url));
    for (const name of readdirSync(migrationDir)
      .filter((n) => n.endsWith('.sql'))
      .sort()) {
      if (this.sqlite.prepare('SELECT name FROM migrations WHERE name=?').get(name)) continue;
      if (existingSchema) {
        mkdirSync(path.join(this.dir, 'backups'), { recursive: true });
        await this.sqlite.backup(path.join(this.dir, 'backups', `before-${name}-${Date.now()}.db`));
      }
      this.sqlite.transaction(() => {
        this.sqlite.exec(readFileSync(path.join(migrationDir, name), 'utf8'));
        this.sqlite
          .prepare('INSERT INTO migrations VALUES (?,?)')
          .run(name, new Date().toISOString());
      })();
    }
    this.sqlite
      .prepare('INSERT OR IGNORE INTO settings VALUES (?,?)')
      .run('venue', JSON.stringify(defaultSettings));
    for (const row of this.sqlite
      .prepare(
        "SELECT id,data FROM orders WHERE json_extract(data,'$.pickupCode') IS NULL OR json_extract(data,'$.orderNumber') IS NULL",
      )
      .all() as { id: string; data: string }[]) {
      const order = JSON.parse(row.data);
      this.sqlite
        .prepare('UPDATE orders SET data=? WHERE id=?')
        .run(
          JSON.stringify({ ...order, ...legacyIdentifiers(order, this.settings.timezone) }),
          row.id,
        );
    }
    for (const user of this.sqlite
      .prepare('SELECT id,username FROM users WHERE username_key IS NULL')
      .all() as { id: string; username: string }[]) {
      this.sqlite
        .prepare('UPDATE users SET username_key=? WHERE id=?')
        .run(user.username.normalize('NFC').trim().toLocaleLowerCase('und'), user.id);
    }
  }
  get settings(): Settings {
    const saved = JSON.parse(
      (
        this.sqlite.prepare('SELECT value FROM settings WHERE key=?').get('venue') as {
          value: string;
        }
      ).value,
    );
    return {
      ...defaultSettings,
      ...saved,
      // Older installations had these enabled before they became opt-in.
      // Fresh stores persist the new false values explicitly.
      pickupDisplayEnabled: saved.pickupDisplayEnabled ?? true,
      isOpen: saved.isOpen ?? true,
      acceptanceMode: saved.acceptanceMode ?? (saved.autoAccept ? 'always' : 'manual'),
      acceptanceSchedule: (saved.acceptanceSchedule ?? [])
        .map((slot: any) => ({
          ...slot,
          days: slot.days ?? [slot.day],
          mode: slot.mode ?? 'automatic',
        }))
        .map(({ day: _, ...slot }: any) => slot),
      display: { ...defaultSettings.display, ...saved.display },
      receipt: { ...defaultSettings.receipt, ...saved.receipt },
      pickup: { ...defaultSettings.pickup, ...saved.pickup },
      appearance: {
        tracker: {
          ...defaultSettings.appearance.tracker,
          ...saved.appearance?.tracker,
          success: {
            ...defaultSettings.appearance.tracker.success,
            ...saved.appearance?.tracker?.success,
          },
          copy: Object.fromEntries(
            Object.entries(defaultSettings.appearance.tracker.copy).map(([key, fallback]) => [
              key,
              { ...fallback, ...saved.appearance?.tracker?.copy?.[key] },
            ]),
          ) as Settings['appearance']['tracker']['copy'],
        },
        guest: {
          ...defaultSettings.appearance.guest,
          ...saved.appearance?.guest,
          copy: { ...defaultSettings.appearance.guest.copy, ...saved.appearance?.guest?.copy },
          signature: {
            ...defaultSettings.appearance.guest.signature,
            ...saved.appearance?.guest?.signature,
          },
          placeholders: Object.fromEntries(
            Object.entries(defaultSettings.appearance.guest.placeholders).map(([key, fallback]) => [
              key,
              { ...fallback, ...saved.appearance?.guest?.placeholders?.[key] },
            ]),
          ) as Settings['appearance']['guest']['placeholders'],
        },
        pos: { ...defaultSettings.appearance.pos, ...saved.appearance?.pos },
      },
    };
  }
  set settings(value: Settings) {
    this.sqlite
      .prepare('UPDATE settings SET value=? WHERE key=?')
      .run(JSON.stringify(value), 'venue');
  }
  products(): Product[] {
    return this.orm
      .select()
      .from(schema.products)
      .all()
      .map((r) => ({ ...JSON.parse(r.data), id: r.id, version: r.version }));
  }
  categories(): Category[] {
    return this.orm
      .select()
      .from(schema.categories)
      .all()
      .map((row) => ({
        ...row,
        availability: JSON.parse(row.availability) as NonNullable<Category['availability']>,
      }))
      .sort((a, b) => a.sort - b.sort);
  }
  order(id: string): Order | undefined {
    const row = this.sqlite.prepare('SELECT data FROM orders WHERE id=?').get(id) as
      { data: string } | undefined;
    return row ? this.withEdit(JSON.parse(row.data)) : undefined;
  }
  orders(limit?: number): Order[] {
    if (limit)
      return (
        this.sqlite.prepare('SELECT data FROM orders ORDER BY number DESC LIMIT ?').all(limit) as {
          data: string;
        }[]
      )
        .map((r) => this.withEdit(JSON.parse(r.data) as Order))
        .reverse();
    return this.orm
      .select()
      .from(schema.orders)
      .all()
      .map((r) => this.withEdit(JSON.parse(r.data) as Order))
      .sort((a, b) => a.number - b.number);
  }
  activeOrders(): Order[] {
    return (
      this.sqlite
        .prepare(
          "SELECT data FROM orders WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing','ready') ORDER BY number",
        )
        .all() as { data: string }[]
    ).map((r) => this.withEdit(JSON.parse(r.data) as Order));
  }
  activeOrderCount(): number {
    return (
      this.sqlite
        .prepare(
          "SELECT count(*) AS count FROM orders WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing','ready')",
        )
        .get() as { count: number }
    ).count;
  }
  historyPage(before: number | undefined, limit: number): Order[] {
    return (
      this.sqlite
        .prepare('SELECT data FROM orders WHERE number < ? ORDER BY number DESC LIMIT ?')
        .all(before ?? Number.MAX_SAFE_INTEGER, limit) as { data: string }[]
    ).map((r) => this.withEdit(JSON.parse(r.data)));
  }
  recentOrders(): Order[] {
    const recent = (
      this.sqlite
        .prepare(
          "SELECT data FROM orders WHERE json_extract(data,'$.updatedAt') > ? ORDER BY number DESC LIMIT 100",
        )
        .all(new Date(Date.now() - 60000).toISOString()) as { data: string }[]
    ).map((r) => this.withEdit(JSON.parse(r.data)));
    return [...new Map([...recent, ...this.activeOrders()].map((o) => [o.id, o])).values()];
  }
  withEdit(order: Order): Order {
    const edit = this.sqlite
      .prepare('SELECT expires_at FROM order_edits WHERE order_id=? AND expires_at>?')
      .get(order.id, new Date().toISOString()) as { expires_at: string } | undefined;
    return { ...order, ...(edit ? { editingUntil: edit.expires_at } : {}) };
  }
  saveOrder(order: Order) {
    const { editingUntil: _, ...data } = order;
    this.sqlite.prepare('UPDATE orders SET data=? WHERE id=?').run(JSON.stringify(data), order.id);
  }
  audit(actor: string, action: string, target: string) {
    this.sqlite
      .prepare('INSERT INTO audit(actor,action,target,at) VALUES (?,?,?,?)')
      .run(actor, action, target, new Date().toISOString());
  }
  close() {
    this.sqlite.close();
  }
}
