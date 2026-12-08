import { it, expect } from 'vitest';
import { DucklingClient } from '@duckling/contracts/client';
it('shares simultaneous public session entry and allows a fresh entry after expiry', async () => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const client = new DucklingClient('', async () => {
    calls++;
    await gate;
    return new Response('{"ok":true}');
  });
  const first = client.enterPublic(),
    second = client.enterPublic();
  expect(first).toBe(second);
  expect(calls).toBe(1);
  release();
  await Promise.all([first, second]);
  await client.enterPublic();
  expect(calls).toBe(2);
});
it('shares simultaneous invitation redemption without caching a completed session', async () => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const client = new DucklingClient('', async () => {
    calls++;
    await gate;
    return new Response('{"kind":"guest"}');
  });
  const first = client.redeem('invitation-code'),
    second = client.redeem('invitation-code');
  expect(first).toBe(second);
  expect(calls).toBe(1);
  release();
  await Promise.all([first, second]);
  await client.redeem('invitation-code');
  expect(calls).toBe(2);
});
it('shares simultaneous GETs but never reuses a pre-mutation read for a new session', async () => {
  let calls = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const client = new DucklingClient('', async () => {
    calls++;
    await gate;
    return new Response('{"ok":true}');
  });
  const one = client.request('/info'),
    two = client.request('/info');
  expect(calls).toBe(1);
  expect(one).toBe(two);
  const login = client.login('owner', 'password');
  const fresh = client.request('/info');
  expect(calls).toBe(3);
  expect(fresh).not.toBe(one);
  release();
  await Promise.all([one, two, login, fresh]);
  await client.request('/info');
  expect(calls).toBe(4);
});
it('binds the browser fetch receiver and sends no empty JSON body', async () => {
  const original = globalThis.fetch;
  const requests: RequestInit[] = [];
  globalThis.fetch = function (this: unknown, _url: RequestInfo | URL, options?: RequestInit) {
    expect(this).toBe(globalThis);
    requests.push(options!);
    return Promise.resolve(
      new Response('{"ok":true}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
  };
  try {
    const client = new DucklingClient();
    await client.logout();
    expect(requests[0].headers).not.toHaveProperty('Content-Type');
    expect(requests[0].signal).toBeInstanceOf(AbortSignal);
  } finally {
    globalThis.fetch = original;
  }
});
