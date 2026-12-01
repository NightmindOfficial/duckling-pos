/** API activity is the primary signal. A failed request is confirmed before blocking the UI. */
export class ConnectionMonitor {
  online = true;
  private listeners = new Set<(online: boolean) => void>();
  private revision = 0;
  private lastSuccess = -Infinity;
  private firstFailure?: number;
  private failures = 0;
  private active = false;
  private probing = false;
  private lastProbe = Date.now();
  static readonly retryInterval = 4000;
  private confirm?: ReturnType<typeof setTimeout>;
  private retry?: ReturnType<typeof setTimeout>;
  private heartbeat?: ReturnType<typeof setTimeout>;
  constructor(
    private health: () => Promise<boolean>,
    private recovered: () => void = () => {},
  ) {}
  stamp() {
    return this.revision;
  }
  subscribe(listener: (online: boolean) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private change(online: boolean) {
    if (this.online === online) return;
    this.online = online;
    this.listeners.forEach((listener) => listener(online));
    if (online) this.recovered();
  }
  succeeded() {
    const retryData = this.failures > 0;
    const wasOnline = this.online;
    this.revision++;
    this.lastSuccess = Date.now();
    this.failures = 0;
    this.firstFailure = undefined;
    clearTimeout(this.confirm);
    clearTimeout(this.retry);
    this.confirm = this.retry = undefined;
    if (this.active) this.scheduleHeartbeat();
    this.change(true);
    if (retryData && wasOnline) this.recovered();
  }
  failed(stamp: number) {
    if (stamp !== this.revision) return; // Ignore an old timeout after a newer successful response.
    this.failures++;
    this.firstFailure ??= Date.now();
    if (!this.active) return;
    const grace = this.lastSuccess === -Infinity ? 8000 : 3000;
    if (!this.confirm)
      this.confirm = setTimeout(
        () => {
          this.confirm = undefined;
          if (
            this.failures >= 2 &&
            this.firstFailure !== undefined &&
            Date.now() - this.firstFailure >= grace
          )
            this.change(false);
        },
        Math.max(0, grace - (Date.now() - this.firstFailure)),
      );
    this.check(ConnectionMonitor.retryInterval);
  }
  check(delay = 0) {
    if (!this.active || this.probing || this.retry) return;
    this.retry = setTimeout(
      () => {
        this.retry = undefined;
        void this.probe();
      },
      Math.max(delay, ConnectionMonitor.retryInterval - (Date.now() - this.lastProbe)),
    );
  }
  private async probe() {
    if (!this.active || this.probing) return;
    this.probing = true;
    this.lastProbe = Date.now();
    const stamp = this.stamp();
    try {
      if (await this.health()) {
        if (this.active) this.succeeded();
      } else if (this.active) this.failed(stamp);
    } catch {
      if (this.active) this.failed(stamp);
    } finally {
      this.probing = false;
      if (this.active && this.failures) this.check(ConnectionMonitor.retryInterval);
    }
  }
  start() {
    this.active = true;
    this.scheduleHeartbeat();
    if (this.failures) this.failed(this.stamp());
  }
  private scheduleHeartbeat() {
    clearTimeout(this.heartbeat);
    this.heartbeat = setTimeout(() => {
      this.check();
      this.scheduleHeartbeat();
    }, 20000);
  }
  stop() {
    this.active = false;
    clearTimeout(this.heartbeat);
    clearTimeout(this.retry);
    clearTimeout(this.confirm);
    this.heartbeat = this.retry = this.confirm = undefined;
  }
}

export const connection = new ConnectionMonitor(
  async () => {
    const response = await fetch('/api/v1/health', {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    });
    if (response.status >= 400 && response.status < 500) return true;
    return response.ok && (await response.json()).ok === true;
  },
  () => window.dispatchEvent(new Event('duckling-reconnected')),
);

export const monitoredFetch: typeof fetch = async (input, init) => {
  const stamp = connection.stamp();
  try {
    const response = await fetch(input, init);
    if (response.status < 500) connection.succeeded();
    else connection.failed(stamp);
    return response;
  } catch (error) {
    if (!init?.signal?.aborted || (error instanceof DOMException && error.name === 'TimeoutError'))
      connection.failed(stamp);
    throw error;
  }
};
