import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Order, Settings } from '@duckling/contracts';
import type { Store } from './db.js';
import type { Principal } from './auth.js';
import { requireThat } from './errors.js';

const cities = {
  de: JSON.parse(
    readFileSync(new URL('../resources/pickup/cities.de.json', import.meta.url), 'utf8'),
  ) as string[],
  en: JSON.parse(
    readFileSync(new URL('../resources/pickup/cities.en.json', import.meta.url), 'utf8'),
  ) as string[],
};
export const phraseLists = { cities };
export function localStamp(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  return ['year', 'month', 'day', 'hour', 'minute', 'second']
    .map((key) => parts.find((part) => part.type === key)!.value)
    .join('');
}
export function resetBucket(date: Date, settings: Settings) {
  const stamp = localStamp(date, settings.timezone),
    reset = settings.pickup.reset;
  if (reset === 'never') return 'never';
  if (reset === 'daily') return `day:${stamp.slice(0, 8)}`;
  if (reset === 'hourly') {
    const offset = new Intl.DateTimeFormat('en', {
      timeZone: settings.timezone,
      timeZoneName: 'longOffset',
    })
      .formatToParts(date)
      .find((part) => part.type === 'timeZoneName')!.value;
    return `hour:${stamp.slice(0, 10)}:${offset}`;
  }
  const monday = new Date(
    Date.UTC(Number(stamp.slice(0, 4)), Number(stamp.slice(4, 6)) - 1, Number(stamp.slice(6, 8))),
  );
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return `week:${monday.toISOString().slice(0, 10)}`;
}
export const pickupKey = (code: string) => code.normalize('NFC').trim().toLocaleLowerCase('und');
const readState = (store: Store, key: string) => {
  const row = store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get(key) as
    { value: string } | undefined;
  return row ? JSON.parse(row.value) : undefined;
};
const saveState = (store: Store, key: string, state: unknown) =>
  store.sqlite
    .prepare(
      'INSERT INTO settings VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',
    )
    .run(key, JSON.stringify(state));

/** Must run inside the same transaction as order insertion and idempotency. */
export function allocatePickup(store: Store, principal: Principal, date = new Date()) {
  const settings = store.settings,
    config = settings.pickup,
    stamp = localStamp(date, settings.timezone);
  const active = store.sqlite
    .prepare(
      "SELECT json_extract(data,'$.pickupKey') AS pickupKey,json_extract(data,'$.pickupPhraseId') AS pickupPhraseId,json_extract(data,'$.pickupCode') AS pickupCode,number FROM orders WHERE json_extract(data,'$.status') IN ('pending','accepted','preparing','ready')",
    )
    .all() as {
    pickupKey: string | null;
    pickupPhraseId: string | null;
    pickupCode: string | null;
    number: number;
  }[];
  const used = new Set(
    active.map(
      (order) =>
        order.pickupKey ??
        pickupKey(order.pickupCode ?? `#${String(order.number).padStart(3, '0')}`),
    ),
  );
  const existing = new Set(
    (
      store.sqlite
        .prepare(
          "SELECT json_extract(data,'$.orderNumber') AS code FROM orders WHERE json_extract(data,'$.orderNumber')>=? AND json_extract(data,'$.orderNumber')<?",
        )
        .all(`${stamp}-`, `${stamp}.`) as { code: string }[]
    ).map((row) => row.code),
  );
  const free = (code: string) => !used.has(pickupKey(code)) && !existing.has(`${stamp}-${code}`);
  let code: string | undefined, phraseId: string | undefined;
  if (config.mode === 'numbers') {
    const invitation = principal.invitationId
      ? (store.sqlite
          .prepare('SELECT pickup_prefix FROM invitations WHERE id=?')
          .get(principal.invitationId) as { pickup_prefix: string | null })
      : undefined;
    const prefix = (
      (principal.kind === 'staff'
        ? config.posPrefix
        : (invitation?.pickup_prefix ?? config.guestPrefix)) ?? config.defaultPrefix
    ).normalize('NFC');
    const key = `pickup:numbers:${JSON.stringify([prefix, config.digits])}`,
      bucket = resetBucket(date, settings);
    const state = readState(store, key),
      limit = 10 ** config.digits;
    const start = state?.bucket === bucket ? state.next % limit : 0;
    for (let i = 0; i < limit; i++) {
      const value = (start + i) % limit,
        candidate = `${prefix}${String(value).padStart(config.digits, '0')}`;
      if (free(candidate)) {
        code = candidate;
        saveState(store, key, { bucket, next: (value + 1) % limit });
        break;
      }
    }
  } else {
    const list = phraseLists[config.phraseList][config.phraseLocale],
      key = `pickup:phrases:${config.phraseList}`;
    const state = readState(store, key) as { remaining: number[] } | undefined;
    const remaining = state?.remaining.length ? state.remaining : list.map((_, index) => index);
    const activeIds = new Set(active.map((order) => order.pickupPhraseId));
    const candidates = remaining.filter(
      (index) => !activeIds.has(`${config.phraseList}:${index}`) && free(list[index]!),
    );
    if (candidates.length) {
      const selected = candidates[randomInt(candidates.length)]!;
      code = list[selected]!;
      phraseId = `${config.phraseList}:${selected}`;
      saveState(store, key, { remaining: remaining.filter((index) => index !== selected) });
    }
  }
  requireThat(
    code,
    409,
    'PICKUP_CODES_BUSY',
    'All eligible pickup codes are in use. Please finish an order or try again shortly.',
  );
  return {
    pickupCode: code,
    pickupKey: pickupKey(code),
    orderNumber: `${stamp}-${code}`,
    ...(phraseId ? { pickupPhraseId: phraseId } : {}),
  };
}
export function legacyIdentifiers(order: Order, timezone: string) {
  const pickupCode = order.pickupCode ?? `#${String(order.number).padStart(3, '0')}`;
  return {
    pickupCode,
    pickupKey: pickupKey(pickupCode),
    orderNumber:
      order.orderNumber ?? `${localStamp(new Date(order.createdAt), timezone)}-${pickupCode}`,
  };
}
