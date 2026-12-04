import { VERSION, type UpdateStatus } from '@duckling/contracts';
import { compare, version } from '../../../scripts/release/common.mjs';
import type { Store } from './db.js';

const hour = 3600000;
const cooldown = 60000;
const cacheKey = 'release-update';
const manifestTypes = [
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
].join(', ');
interface CachedRelease {
  repository: string;
  channel: string;
  latestVersion: string | null;
  digest: string | null;
  checkedAt: string;
}
export interface UpdateOptions {
  repository?: string;
  channel?: string;
  enabled?: boolean;
  distribution?: 'docker' | 'source';
}
export function updateRepository(value = ''): string | null {
  const repo = value
    .trim()
    .replace(/^https:\/\/github\.com\//, '')
    .replace(/\.git$/, '');
  return /^[a-z\d][a-z\d_.-]*\/[a-z\d][a-z\d_.-]*$/i.test(repo) ? repo.toLowerCase() : null;
}

// One checker per server, shared by every administrator. Network failures never affect POS health.
export class UpdateChecker {
  private readonly repo: string | null;
  private readonly channel: 'stable' | 'preview';
  private cached: CachedRelease | undefined;
  private attempt: number | undefined;
  private inFlight: Promise<void> | undefined;
  private controller: AbortController | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private failed = false;
  private publishing = false;
  constructor(
    private readonly store: Store,
    private readonly options: UpdateOptions = {},
    private readonly fetcher: typeof fetch = fetch,
    private readonly now: () => number = Date.now,
    private readonly currentVersion = VERSION,
  ) {
    this.repo = updateRepository(options.repository);
    this.channel =
      options.channel === 'stable' || options.channel === 'preview'
        ? options.channel
        : version(currentVersion).prerelease.length
          ? 'preview'
          : 'stable';
    try {
      const row = store.sqlite.prepare('SELECT value FROM settings WHERE key=?').get(cacheKey) as
        { value: string } | undefined;
      const saved = row && (JSON.parse(row.value) as CachedRelease);
      if (
        saved &&
        saved.repository === this.repo &&
        saved.channel === this.channel &&
        Number.isFinite(Date.parse(saved.checkedAt)) &&
        ((saved.latestVersion === null && saved.digest === null) ||
          (typeof saved.latestVersion === 'string' &&
            version(saved.latestVersion) &&
            typeof saved.digest === 'string' &&
            /^sha256:[a-f0-9]{64}$/.test(saved.digest)))
      )
        this.cached = saved;
    } catch {
      /* An invalid cache can be replaced by the next successful check. */
    }
  }
  get status(): UpdateStatus {
    const enabled = this.options.enabled !== false && !!this.repo;
    const latest = enabled ? (this.cached?.latestVersion ?? null) : null;
    const available = !!latest && !this.publishing && compare(latest, this.currentVersion) > 0;
    return {
      enabled,
      distribution: this.options.distribution ?? 'source',
      repository: this.repo,
      channel: this.channel,
      currentVersion: this.currentVersion,
      latestVersion: latest,
      releaseUrl: latest ? `https://github.com/${this.repo}/releases/tag/v${latest}` : null,
      image: this.repo ? `ghcr.io/${this.repo}:${this.channel}` : null,
      updateAvailable: available,
      checkedAt: enabled ? (this.cached?.checkedAt ?? null) : null,
      checking: !!this.inFlight,
      checkFailed: this.failed,
      retryAfterSeconds:
        this.attempt === undefined
          ? 0
          : Math.max(0, Math.ceil((this.attempt + cooldown - this.now()) / 1000)),
      state:
        this.options.enabled === false
          ? 'disabled'
          : !this.repo
            ? 'unconfigured'
            : this.failed
              ? 'error'
              : this.publishing
                ? 'publishing'
                : !this.cached
                  ? 'unchecked'
                  : available
                    ? 'available'
                    : latest
                      ? 'current'
                      : 'no-release',
    };
  }
  start() {
    if (!this.status.enabled || this.stopped || this.timer) return;
    const schedule = (delay: number) => {
      this.timer = setTimeout(() => {
        this.timer = undefined;
        void this.check().finally(() => {
          if (!this.stopped) schedule(hour);
        });
      }, delay);
      this.timer.unref();
    };
    const age = this.cached ? this.now() - Date.parse(this.cached.checkedAt) : hour;
    schedule(Math.max(1000, hour - Math.max(0, age)));
  }
  async stop() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.controller?.abort();
    await this.inFlight;
  }
  check(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    if (!this.status.enabled || this.stopped || this.status.retryAfterSeconds)
      return Promise.resolve();
    this.attempt = this.now();
    this.controller = new AbortController();
    const timeout = setTimeout(() => this.controller?.abort(), 12000);
    timeout.unref();
    this.inFlight = this.lookup(this.controller.signal)
      .then((result) => {
        if (this.stopped) return;
        this.failed = false;
        this.publishing = result === 'publishing';
        if (result === 'publishing') return;
        this.store.sqlite
          .prepare('INSERT OR REPLACE INTO settings (key,value) VALUES (?,?)')
          .run(cacheKey, JSON.stringify(result));
        this.cached = result;
      })
      .catch(() => {
        if (!this.stopped) this.failed = true;
      })
      .finally(() => {
        this.controller?.abort();
        clearTimeout(timeout);
        this.inFlight = undefined;
        this.controller = undefined;
      });
    return this.inFlight;
  }
  private async json(url: string, signal: AbortSignal, limit: number): Promise<unknown> {
    const response = await this.fetcher(url, {
      signal,
      redirect: 'error',
      headers: { Accept: 'application/json', 'User-Agent': `Duckling-POS/${this.currentVersion}` },
    });
    if (!response.ok || !response.body) throw new Error('Update source unavailable');
    const reader = response.body.getReader();
    let text = '',
      size = 0;
    const decoder = new TextDecoder();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) throw new Error('Update response too large');
        text += decoder.decode(value, { stream: true });
      }
      return JSON.parse(text + decoder.decode());
    } finally {
      await reader.cancel();
    }
  }
  private async lookup(signal: AbortSignal): Promise<CachedRelease | 'publishing'> {
    const repo = this.repo!;
    const releases = await this.json(
      `https://api.github.com/repos/${repo}/releases?per_page=30`,
      signal,
      2 * 1024 * 1024,
    );
    if (!Array.isArray(releases)) throw new Error('Invalid release list');
    const candidates: string[] = [];
    for (const release of releases) {
      if (
        !release ||
        typeof release !== 'object' ||
        release.draft !== false ||
        typeof release.prerelease !== 'boolean' ||
        typeof release.tag_name !== 'string' ||
        !release.tag_name.startsWith('v')
      )
        continue;
      try {
        const parsed = version(release.tag_name.slice(1));
        if (
          this.channel === 'preview'
            ? parsed.prerelease.length && release.prerelease
            : !parsed.prerelease.length && !release.prerelease
        )
          candidates.push(parsed.value);
      } catch {
        /* Other tags are not product releases. */
      }
    }
    candidates.sort((a, b) => compare(b, a));
    const latestVersion = candidates[0] ?? null;
    let digest: string | null = null;
    if (latestVersion) {
      const token = (await this.json(
        `https://ghcr.io/token?service=ghcr.io&scope=repository:${repo}:pull`,
        signal,
        32768,
      )) as { token?: string };
      if (typeof token.token !== 'string' || !token.token) throw new Error('Registry unavailable');
      const manifest = async (tag: string) => {
        const response = await this.fetcher(`https://ghcr.io/v2/${repo}/manifests/${tag}`, {
          method: 'HEAD',
          signal,
          redirect: 'error',
          headers: { Accept: manifestTypes, Authorization: `Bearer ${token.token}` },
        });
        const value = response.headers.get('docker-content-digest');
        if (!response.ok || !value || !/^sha256:[a-f0-9]{64}$/.test(value))
          throw new Error('Image unavailable');
        return value;
      };
      // The publisher promotes the multi-platform index unchanged, after publishing its release.
      const [channelDigest, versionDigest] = await Promise.all([
        manifest(this.channel),
        manifest(latestVersion),
      ]);
      if (channelDigest !== versionDigest) return 'publishing';
      digest = versionDigest;
    }
    return {
      repository: repo,
      channel: this.channel,
      latestVersion,
      digest,
      checkedAt: new Date(this.now()).toISOString(),
    };
  }
}
