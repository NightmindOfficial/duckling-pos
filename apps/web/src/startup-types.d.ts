export {};

declare global {
  interface DucklingBoot {
    active: boolean;
    painted: Promise<unknown>;
    loadingAnimation?: Promise<string | undefined>;
    ready(): void;
    fail(): void;
  }
  interface Window {
    DucklingReceipt?: { closeReceipt(): void; printReceipt(): void };
    ducklingBoot?: DucklingBoot;
  }
}
