import { afterEach, expect, it, vi } from 'vitest';
import { ConnectionMonitor } from './connection-state';
afterEach(() => vi.useRealTimers());
it('retries startup data after ten seconds without showing an early modal', async () => {
  vi.useFakeTimers();
  const recovered = vi.fn(),
    health = vi.fn(async () => true),
    monitor = new ConnectionMonitor(health, recovered);
  monitor.start();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(9999);
  expect(health).not.toHaveBeenCalled();
  expect(monitor.online).toBe(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(health).toHaveBeenCalledTimes(1);
  expect(recovered).toHaveBeenCalledTimes(1);
  monitor.stop();
});
it('coalesces startup failures and focus storms into one probe per ten seconds', async () => {
  vi.useFakeTimers();
  const health = vi.fn(async () => false),
    monitor = new ConnectionMonitor(health);
  monitor.start();
  for (let i = 0; i < 100; i++) {
    monitor.failed(monitor.stamp());
    monitor.check();
  }
  await vi.advanceTimersByTimeAsync(9999);
  expect(health).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(health).toHaveBeenCalledTimes(1);
  for (let i = 0; i < 100; i++) monitor.check();
  await vi.advanceTimersByTimeAsync(9999);
  expect(health).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(health).toHaveBeenCalledTimes(2);
  expect(monitor.online).toBe(false);
  monitor.stop();
});
it('does not overlap health requests even when responses take longer than the retry interval', async () => {
  vi.useFakeTimers();
  let resolve!: (value: boolean) => void;
  const health = vi.fn(
      () =>
        new Promise<boolean>((done) => {
          resolve = done;
        }),
    ),
    monitor = new ConnectionMonitor(health);
  monitor.start();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(20000);
  expect(health).toHaveBeenCalledTimes(1);
  resolve(false);
  await vi.advanceTimersByTimeAsync(10000);
  expect(health).toHaveBeenCalledTimes(2);
  monitor.stop();
  resolve(true);
});
it('stops all automatic probes after two minutes, including focus and late responses', async () => {
  vi.useFakeTimers();
  const health = vi.fn(async () => false),
    recovered = vi.fn();
  const monitor = new ConnectionMonitor(health, recovered);
  const changed = vi.fn();
  monitor.subscribe(changed);
  monitor.start();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(119999);
  expect(monitor.exhausted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(monitor.exhausted).toBe(true);
  expect(monitor.online).toBe(false);
  const count = health.mock.calls.length;
  for (let i = 0; i < 50; i++) monitor.check();
  monitor.succeeded();
  monitor.start();
  await vi.advanceTimersByTimeAsync(300000);
  expect(health).toHaveBeenCalledTimes(count);
  expect(recovered).not.toHaveBeenCalled();
  expect(monitor.online).toBe(false);
  expect(changed).toHaveBeenLastCalledWith(false);
  monitor.stop();
});
it('aborts an in-flight health request when the retry budget expires', async () => {
  vi.useFakeTimers();
  let signal!: AbortSignal, resolve!: (healthy: boolean) => void;
  const monitor = new ConnectionMonitor((input) => {
    signal = input;
    return new Promise<boolean>((done) => {
      resolve = done;
    });
  });
  monitor.start();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(120000);
  expect(signal.aborted).toBe(true);
  resolve(true);
  await vi.advanceTimersByTimeAsync(1);
  expect(monitor.online).toBe(false);
  expect(monitor.exhausted).toBe(true);
  monitor.stop();
});
it('starts a new two-minute budget for an outage after a successful recovery', async () => {
  vi.useFakeTimers();
  const monitor = new ConnectionMonitor(async () => false);
  monitor.start();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(110000);
  monitor.succeeded();
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(119999);
  expect(monitor.exhausted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(monitor.exhausted).toBe(true);
  monitor.stop();
});
it('uses a quiet heartbeat and postpones it when normal API traffic succeeds', async () => {
  vi.useFakeTimers();
  const health = vi.fn(async () => true),
    monitor = new ConnectionMonitor(health);
  monitor.start();
  await vi.advanceTimersByTimeAsync(10000);
  expect(health).not.toHaveBeenCalled();
  monitor.succeeded();
  await vi.advanceTimersByTimeAsync(19999);
  expect(health).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(2);
  expect(health).toHaveBeenCalledTimes(1);
  monitor.stop();
});
it('restores a confirmed outage immediately and emits one recovery event', async () => {
  vi.useFakeTimers();
  const recovered = vi.fn(),
    monitor = new ConnectionMonitor(async () => false, recovered);
  monitor.start();
  monitor.succeeded();
  monitor.failed(monitor.stamp());
  monitor.failed(monitor.stamp());
  await vi.advanceTimersByTimeAsync(3000);
  expect(monitor.online).toBe(false);
  monitor.succeeded();
  monitor.succeeded();
  expect(monitor.online).toBe(true);
  expect(recovered).toHaveBeenCalledTimes(1);
  monitor.stop();
});
it('ignores a failed response that predates a newer successful request', async () => {
  vi.useFakeTimers();
  const health = vi.fn(async () => false),
    monitor = new ConnectionMonitor(health);
  monitor.start();
  const stamp = monitor.stamp();
  monitor.succeeded();
  monitor.failed(stamp);
  await vi.advanceTimersByTimeAsync(10000);
  expect(health).not.toHaveBeenCalled();
  expect(monitor.online).toBe(true);
  monitor.stop();
});
