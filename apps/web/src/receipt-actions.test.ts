import { afterEach, expect, it, vi } from 'vitest';
import { returnFromReceipt, printReceipt } from './receipt-actions';
afterEach(() => vi.unstubAllGlobals());

it('closes the native receipt instead of navigating its empty browser history', () => {
  const closeReceipt = vi.fn(),
    back = vi.fn();
  vi.stubGlobal('window', { DucklingReceipt: { closeReceipt }, history: { back } });
  returnFromReceipt();
  expect(closeReceipt).toHaveBeenCalledOnce();
  expect(back).not.toHaveBeenCalled();
});

it('uses Android printing inside the app', () => {
  const nativePrint = vi.fn(),
    print = vi.fn();
  vi.stubGlobal('window', { DucklingReceipt: { printReceipt: nativePrint }, print });
  printReceipt();
  expect(nativePrint).toHaveBeenCalledOnce();
  expect(print).not.toHaveBeenCalled();
});

it('keeps browser back and printing for ordinary web receipts', () => {
  const back = vi.fn(),
    print = vi.fn();
  vi.stubGlobal('window', { history: { back }, print });
  returnFromReceipt();
  printReceipt();
  expect(back).toHaveBeenCalledOnce();
  expect(print).toHaveBeenCalledOnce();
});
