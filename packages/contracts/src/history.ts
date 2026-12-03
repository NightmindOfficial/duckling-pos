import type { Order, OrderStatus } from './index.js';
import type { ServiceMode } from './commerce.js';

export interface HistoryQuery {
  page: number;
  limit: number;
  q?: string;
  status?: OrderStatus;
  source?: 'guest' | 'pos';
  serviceMode?: ServiceMode;
  from?: string;
  to?: string;
  through?: number;
}
export interface HistoryPage {
  items: Order[];
  total: number;
  page: number;
  pageCount: number;
  limit: number;
  through: number;
}
