import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { Store } from './db.js';
import { UpdateChecker, updateRepository, type UpdateOptions } from './update-checker.js';

const cleanup: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const fn of cleanup.splice(0).reverse()) await fn();
  vi.useRealTimers();
});
const digest = `sha256:${'a'.repeat(64)}`;
const release = (tag: string, extra = {}) => ({
  tag_name: `v${tag}`,
  draft: false,
  prerelease: tag.includes('-'),
  ...extra,
});
async function fixture(options: UpdateOptions = {}, current = '1.0.0') {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'duckling-updates-'));
  const store = new Store(dir);
  await store.migrate();
  let time = Date.parse('2026-12-02T10:00:00Z');
  let releases = [release('1.1.0')];
  let broken = false,
    channelDigest = digest;
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    expect(new URL(String(url)).hostname).toMatch(/^(api\.github\.com|ghcr\.io)$/);
    expect(init?.redirect).toBe('error');
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    if (broken) throw new Error('Offline');
    if (String(url).startsWith('https://api.github.com/')) return Response.json(releases);
    if (String(url).startsWith('https://ghcr.io/token?'))
      return Response.json({ token: 'public-pull-token' });
    expect(init?.method).toBe('HEAD');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer public-pull-token');
    return new Response(null, {
      headers: {
        'docker-content-digest': /manifests\/(stable|preview)$/.test(String(url))
          ? channelDigest
          : digest,
      },
    });
  });
  const checker = new UpdateChecker(
    store,
    { repository: 'Owner/Cafe', distribution: 'docker', ...options },
    fetcher,
    () => time,
    current,
  );
  cleanup.push(
    async () => {
      store.close();
      await rm(dir, { recursive: true, force: true });
    },
    () => checker.stop(),
  );
  return {
    checker,
    fetcher,
    store,
    clock: (value: number) => {
      time += value;
    },
    releases: (value: typeof releases) => {
      releases = value;
    },
    offline: () => {
      broken = true;
    },
    publishing: () => {
      channelDigest = `sha256:${'b'.repeat(64)}`;
    },
  };
}

describe('release update checks', () => {
  it('only accepts GitHub repositories and stays offline for unconfigured or disabled installations', async () => {
    expect(updateRepository('https://github.com/NightmindOfficial/duckling-pos')).toBe(
      'nightmindofficial/duckling-pos',
    );
    for (const invalid of ['https://example.com/a/b', '../secret', 'a/b/c', 'a/b?token=secret'])
      expect(updateRepository(invalid)).toBeNull();
    for (const options of [{ repository: undefined }, { enabled: false }]) {
      const f = await fixture(options);
      f.checker.start();
      await f.checker.check();
      expect(f.fetcher).not.toHaveBeenCalled();
      expect(f.checker.status.enabled).toBe(false);
    }
  });
  it('checks one request at a time, verifies the promoted image and throttles all administrators', async () => {
    const f = await fixture();
    const first = f.checker.check();
    expect(f.checker.check()).toBe(first);
    expect(f.checker.status.checking).toBe(true);
    await first;
    expect(f.checker.status).toMatchObject({
      updateAvailable: true,
      latestVersion: '1.1.0',
      image: 'ghcr.io/owner/cafe:stable',
      state: 'available',
      checking: false,
    });
    expect(f.fetcher).toHaveBeenCalledTimes(4);
    await f.checker.check();
    expect(f.fetcher).toHaveBeenCalledTimes(4);
    f.clock(60000);
    await f.checker.check();
    expect(f.fetcher).toHaveBeenCalledTimes(8);
  });
  it('selects semantic versions and keeps stable and preview releases separate', async () => {
    const stable = await fixture();
    stable.releases([
      release('1.9.0'),
      release('1.10.0'),
      release('2.0.0-rc.10'),
      release('9.0.0', { draft: true }),
      release('broken'),
    ]);
    await stable.checker.check();
    expect(stable.checker.status.latestVersion).toBe('1.10.0');
    const preview = await fixture({}, '2.0.0-rc.2');
    preview.releases([release('2.0.0-rc.9'), release('2.0.0-rc.10'), release('2.0.0')]);
    await preview.checker.check();
    expect(preview.checker.status).toMatchObject({
      channel: 'preview',
      latestVersion: '2.0.0-rc.10',
      updateAvailable: true,
    });
  });
  it('does not advertise a new release until its channel digest matches the version image', async () => {
    const f = await fixture();
    f.publishing();
    await f.checker.check();
    expect(f.checker.status).toMatchObject({
      state: 'publishing',
      updateAvailable: false,
      latestVersion: null,
      checkFailed: false,
    });
  });
  it('retains the verified result on failure and across restart without delaying startup', async () => {
    const f = await fixture();
    await f.checker.check();
    const checkedAt = f.checker.status.checkedAt;
    f.offline();
    f.clock(60000);
    await f.checker.check();
    expect(f.checker.status).toMatchObject({
      updateAvailable: true,
      latestVersion: '1.1.0',
      checkedAt,
      checkFailed: true,
    });
    const restart = new UpdateChecker(
      f.store,
      { repository: 'owner/cafe' },
      f.fetcher,
      Date.now,
      '1.0.0',
    );
    cleanup.push(() => restart.stop());
    expect(restart.status).toMatchObject({
      latestVersion: '1.1.0',
      updateAvailable: true,
      checkedAt,
    });
    const anotherRepo = new UpdateChecker(f.store, { repository: 'another/cafe' }, f.fetcher);
    cleanup.push(() => anotherRepo.stop());
    expect(anotherRepo.status.latestVersion).toBeNull();
  });
  it('handles no releases and avoids downgrades and equal-version notices', async () => {
    const f = await fixture();
    f.releases([]);
    await f.checker.check();
    expect(f.checker.status).toMatchObject({ state: 'no-release', updateAvailable: false });
    for (const latest of ['0.9.0', '1.0.0']) {
      f.clock(60000);
      f.releases([release(latest)]);
      await f.checker.check();
      expect(f.checker.status).toMatchObject({ state: 'current', updateAvailable: false });
    }
  });
  it('runs after startup and then hourly, rather than doing network work in the startup path', async () => {
    const f = await fixture();
    vi.useFakeTimers();
    f.checker.start();
    expect(f.fetcher).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(f.fetcher).toHaveBeenCalledTimes(4);
    f.clock(3600000);
    await vi.advanceTimersByTimeAsync(3600000);
    expect(f.fetcher).toHaveBeenCalledTimes(8);
  });
  it('times out slow sources and cancels outstanding requests during shutdown', async () => {
    const f = await fixture();
    f.fetcher.mockImplementation(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')), {
            once: true,
          });
        }),
    );
    vi.useFakeTimers();
    const checking = f.checker.check();
    await vi.advanceTimersByTimeAsync(12000);
    await checking;
    expect(f.checker.status).toMatchObject({ state: 'error', checking: false });
    f.clock(60000);
    const next = f.checker.check();
    await f.checker.stop();
    await next;
    expect(
      f.store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get('release-update'),
    ).toBeUndefined();
  });
});
