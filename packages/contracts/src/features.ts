/** Package metadata stays separate from presentation; existing settings remain backwards compatible. */
export const featurePackages = [
  {
    id: 'order-methods',
    setting: 'orderMethodsEnabled',
    name: 'Order methods',
    description:
      'Ask whether an order is for here or to take away. Show the choice on tickets, tracking and receipts.',
  },
  {
    id: 'prices',
    setting: 'pricesEnabled',
    name: 'Prices',
    description:
      'Show prices, calculate order totals and include prices on receipts. No payment is collected.',
  },
] as const;
