import { DucklingClient } from '@duckling/contracts/client';
import { monitoredFetch } from './connection-state';
export const api = new DucklingClient('', monitoredFetch);
