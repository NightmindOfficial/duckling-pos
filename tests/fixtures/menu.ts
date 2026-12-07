import { randomUUID } from 'node:crypto';
import type { ProductInput } from '@duckling/contracts';
import type { Store } from '../../apps/server/src/db.js';

export function seed(store: Store) {
  if (store.products().length) return;
  const coffee = randomUUID(),
    tea = randomUUID(),
    bakery = randomUUID();
  [
    [coffee, 'Coffee', 0],
    [tea, 'Tea & more', 1],
    [bakery, 'Bakery', 2],
  ].forEach((row, index) =>
    store.sqlite
      .prepare('INSERT INTO categories (id,name,sort,color) VALUES (?,?,?,?)')
      .run(...row, ['#e4ebd9', '#dceaf1', '#f6e9c8'][index]),
  );
  const milk = {
    id: 'milk',
    name: 'Milk',
    min: 1,
    max: 1,
    options: [
      { id: 'whole', name: 'Whole milk', price: 0 },
      { id: 'oat', name: 'Oat milk', price: 40 },
    ],
  };
  const extras = {
    id: 'extras',
    name: 'A little extra',
    min: 0,
    max: 2,
    options: [
      { id: 'shot', name: 'Extra shot', price: 80 },
      { id: 'decaf', name: 'Decaf', price: 0 },
    ],
  };
  const menu: [string, string, string, number, string, ProductInput['groups']][] = [
    [
      'Flat White',
      'Double espresso, silky milk. A small daily ritual.',
      coffee,
      360,
      '#ddba9c',
      [milk, extras],
    ],
    [
      'Cappuccino',
      'Espresso, warm milk and a cloud of foam.',
      coffee,
      340,
      '#c8a078',
      [milk, extras],
    ],
    ['Latte', 'Your unhurried morning, in a cup.', coffee, 380, '#e7cdb1', [milk, extras]],
    ['Espresso', 'Small cup. Big character. Our house roast.', coffee, 240, '#9f7055', [extras]],
    ['Americano', 'A double shot, stretched with hot water.', coffee, 290, '#b28e73', [extras]],
    ['Matcha Latte', 'Ceremonial green tea, gently whisked.', tea, 420, '#b2c397', [milk]],
    ['Chai Latte', 'Comforting spices and steamed milk.', tea, 390, '#d0aa85', [milk]],
    ['Butter Croissant', 'Golden, flaky and fresh from the oven.', bakery, 280, '#dbad60', []],
  ];
  menu.forEach(([name, description, categoryId, price, color, groups], sort) => {
    const product: ProductInput = {
      name,
      description,
      categoryId,
      price,
      color,
      groups,
      available: true,
      archived: false,
      image: '',
      sort,
    };
    store.sqlite
      .prepare('INSERT INTO products VALUES (?,?,1)')
      .run(randomUUID(), JSON.stringify(product));
  });
}
