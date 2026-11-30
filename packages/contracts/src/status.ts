import type { OrderStatus } from './index.js';

export const terminalStatuses: OrderStatus[] = ['completed', 'cancelled', 'rejected'];
export const nextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ['accepted', 'rejected', 'cancelled'],
  accepted: ['preparing', 'ready', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  rejected: [],
  cancelled: [],
};
