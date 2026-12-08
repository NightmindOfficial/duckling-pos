import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import type { FastifyRequest, FastifyReply } from 'fastify';
import type { Role } from '@duckling/contracts';
import type { Store } from './db.js';
import { requireThat } from './errors.js';

export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const secret = () => randomBytes(32).toString('base64url');
export const sameSecret = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
export const passwordHash = (password: string) =>
  hash(password, { algorithm: 2, memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const passwordMatches = (password: string, value: string) => verify(value, password);
export function invitationToken(store: Store, id: string) {
  let key = store.sqlite.prepare("SELECT value FROM settings WHERE key='invitation-key'").get() as
    { value: string } | undefined;
  if (!key) {
    key = { value: secret() };
    store.sqlite.prepare('INSERT INTO settings VALUES (?,?)').run('invitation-key', key.value);
  }
  return createHmac('sha256', key.value).update(`invitation:${id}`).digest('base64url');
}
export function normalizedUsername(value: string) {
  const username = value.normalize('NFC').trim();
  requireThat(
    username.length >= 2 && username.length <= 50 && /^[\p{L}\p{M}\p{N}_. '’-]+$/u.test(username),
    400,
    'INVALID_USERNAME',
    'Use letters, numbers, spaces, dots, underscores or hyphens for the username.',
  );
  return { username, key: username.toLocaleLowerCase('und') };
}
export function pinLookup(store: Store, pin: string) {
  let key = store.sqlite.prepare("SELECT value FROM settings WHERE key='pin-key'").get() as
    { value: string } | undefined;
  if (!key) {
    key = { value: secret() };
    store.sqlite.prepare('INSERT INTO settings VALUES (?,?)').run('pin-key', key.value);
  }
  return digest(`${key.value}:${pin}`);
}
export interface Principal {
  darkMode?: boolean;
  kind: 'staff' | 'guest' | 'display';
  sessionHash: string;
  userId?: string;
  username?: string;
  role?: Role;
  invitationId?: string;
  displayName?: string;
}
declare module 'fastify' {
  interface FastifyRequest {
    principal: Principal | null;
  }
}
export function sessionFor(store: Store, token?: string): Principal | null {
  if (!token) return null;
  const row = store.sqlite
    .prepare(
      `SELECT s.*, u.username, u.role, u.dark_mode, i.revoked, i.display_name FROM sessions s LEFT JOIN users u ON u.id=s.user_id LEFT JOIN invitations i ON i.id=s.invitation_id WHERE s.token_hash=? AND s.expires_at>?`,
    )
    .get(digest(token), new Date().toISOString()) as any;
  if (
    !row ||
    row.revoked ||
    (row.kind === 'guest' && !row.invitation_id && !store.settings.publicAccessEnabled) ||
    (row.kind === 'staff' && !row.user_id) ||
    (row.kind === 'display' && !store.settings.pickupDisplayEnabled)
  )
    return null;
  if (
    row.kind === 'guest' &&
    (!row.last_active_at || Date.parse(row.last_active_at) <= Date.now() - 10 * 60000)
  ) {
    store.sqlite.prepare('DELETE FROM sessions WHERE token_hash=?').run(row.token_hash);
    return null;
  }
  return {
    kind: row.kind,
    sessionHash: row.token_hash,
    userId: row.user_id,
    username: row.username,
    role: row.role,
    ...(row.kind === 'staff' ? { darkMode: row.dark_mode === 1 } : {}),
    invitationId: row.invitation_id,
    displayName: row.kind === 'guest' ? row.display_name : undefined,
  };
}
export function createSession(
  store: Store,
  reply: FastifyReply,
  secure: boolean,
  kind: Principal['kind'],
  userId: string | null = null,
  invitationId: string | null = null,
) {
  const token = secret();
  const days = kind === 'staff' ? 0.5 : kind === 'guest' ? 7 : 30;
  store.sqlite.prepare('DELETE FROM sessions WHERE expires_at<?').run(new Date().toISOString());
  store.sqlite
    .prepare(
      'INSERT INTO sessions(token_hash,kind,user_id,invitation_id,expires_at,last_active_at) VALUES (?,?,?,?,?,?)',
    )
    .run(
      digest(token),
      kind,
      userId,
      invitationId,
      new Date(Date.now() + days * 86400000).toISOString(),
      new Date().toISOString(),
    );
  reply.setCookie('duckling_session', token, {
    path: '/',
    httpOnly: true,
    secure,
    sameSite: 'strict',
    maxAge: days * 86400,
  });
  return token;
}
export function authenticated(request: FastifyRequest) {
  requireThat(request.principal, 401, 'SIGN_IN_REQUIRED', 'Please sign in or open an invitation.');
  return request.principal;
}
export function staff(request: FastifyRequest, roles: Role[] = ['admin', 'barista', 'kitchen']) {
  const principal = authenticated(request);
  requireThat(
    principal.kind === 'staff' && principal.role && roles.includes(principal.role),
    403,
    'FORBIDDEN',
    'This action is not permitted.',
  );
  return principal;
}
export const admin = (request: FastifyRequest) => staff(request, ['admin']);
