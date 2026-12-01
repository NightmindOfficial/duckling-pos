import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { AccountPasswordSchema, AccountPinSchema } from '@duckling/contracts';
import { staff, passwordMatches, passwordHash, pinLookup } from './auth.js';
import { requireThat } from './errors.js';
import type { Store } from './db.js';

export function registerAccountRoutes(app: FastifyInstance, store: Store, prefix: string) {
  app.get(`${prefix}/account`, async (req) => {
    const user = staff(req);
    const row = store.sqlite
      .prepare(
        'SELECT username,role,(pin_hash IS NOT NULL) AS pinEnabled,dark_mode AS darkMode FROM users WHERE id=?',
      )
      .get(user.userId) as { username: string; role: string; pinEnabled: number; darkMode: number };
    return { ...row, darkMode: row.darkMode === 1 };
  });
  app.put(
    `${prefix}/account/preferences`,
    {
      schema: { body: Type.Object({ darkMode: Type.Boolean() }, { additionalProperties: false }) },
    },
    async (req) => {
      const user = staff(req),
        body = req.body as { darkMode: boolean };
      store.sqlite
        .prepare('UPDATE users SET dark_mode=? WHERE id=?')
        .run(body.darkMode ? 1 : 0, user.userId);
      return { darkMode: body.darkMode };
    },
  );
  const verify = async (id: string, password: string) => {
    const row = store.sqlite.prepare('SELECT password_hash FROM users WHERE id=?').get(id) as {
      password_hash: string;
    };
    requireThat(
      row && (await passwordMatches(password, row.password_hash)),
      403,
      'CURRENT_PASSWORD_INVALID',
      'Your current password is incorrect.',
    );
    return row.password_hash;
  };
  const unchanged = (id: string, hash: string) =>
    requireThat(
      (
        store.sqlite.prepare('SELECT password_hash FROM users WHERE id=?').get(id) as {
          password_hash: string;
        }
      )?.password_hash === hash,
      409,
      'ACCOUNT_CHANGED',
      'Your account changed. Please try again.',
    );
  app.put(
    `${prefix}/account/password`,
    {
      schema: { body: AccountPasswordSchema },
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    },
    async (req) => {
      const user = staff(req),
        body = req.body as { currentPassword: string; newPassword: string };
      const previous = await verify(user.userId!, body.currentPassword),
        hashed = await passwordHash(body.newPassword);
      store.sqlite.transaction(() => {
        unchanged(user.userId!, previous);
        store.sqlite
          .prepare('UPDATE users SET password_hash=? WHERE id=?')
          .run(hashed, user.userId);
        store.sqlite
          .prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?')
          .run(user.userId, user.sessionHash);
        store.audit(user.username!, 'account.password_changed', user.userId!);
      })();
      return { ok: true };
    },
  );
  app.put(
    `${prefix}/account/pin`,
    {
      schema: { body: AccountPinSchema },
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    },
    async (req) => {
      const user = staff(req),
        body = req.body as { currentPassword: string; pin: string | null };
      const previous = await verify(user.userId!, body.currentPassword);
      const lookup = body.pin === null ? null : pinLookup(store, body.pin),
        hashed = body.pin === null ? null : await passwordHash(body.pin);
      store.sqlite.transaction(() => {
        unchanged(user.userId!, previous);
        requireThat(
          lookup === null ||
            !store.sqlite
              .prepare('SELECT id FROM users WHERE pin_lookup=? AND id<>?')
              .get(lookup, user.userId),
          409,
          'PIN_IN_USE',
          'Choose another PIN.',
        );
        store.sqlite
          .prepare('UPDATE users SET pin_hash=?,pin_lookup=? WHERE id=?')
          .run(hashed, lookup, user.userId);
        store.audit(
          user.username!,
          body.pin === null ? 'account.pin_removed' : 'account.pin_changed',
          user.userId!,
        );
      })();
      return { ok: true };
    },
  );
}
