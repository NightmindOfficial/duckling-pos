/** Package metadata stays separate from presentation; existing settings remain backwards compatible. */
export const featurePackages = [
  {
    id: 'pickup-display',
    setting: 'pickupDisplayEnabled',
    name: 'Pickup display',
    description:
      'Show live pickup codes on a shared screen. Pair screens from the display settings or POS.',
  },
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
