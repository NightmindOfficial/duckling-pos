export const productTagDefinitions = [
  { id: 'gluten-free', de: 'Glutenfrei', en: 'Gluten-free' },
  { id: 'lactose-free', de: 'Laktosefrei', en: 'Lactose-free' },
  { id: 'contains-alcohol', de: 'Mit Alkohol', en: 'Contains alcohol' },
  { id: 'quinine', de: 'Chininhaltig', en: 'Contains quinine' },
  { id: 'vegetarian', de: 'Vegetarisch', en: 'Vegetarian' },
  { id: 'vegan', de: 'Vegan', en: 'Vegan' },
  { id: 'spicy', de: 'Scharf', en: 'Spicy' },
  { id: 'caffeine-free', de: 'Koffeinfrei', en: 'Caffeine-free' },
  { id: 'organic', de: 'Bio', en: 'Organic' },
] as const;
export type ProductTag = (typeof productTagDefinitions)[number]['id'];

/** Historical order snapshots keep the original declaration. */
export const legacyProductTagDefinitions = [
  { id: 'alcohol-free', de: 'Alkoholfrei', en: 'Alcohol-free' },
] as const;
export type FoodTag = ProductTag | (typeof legacyProductTagDefinitions)[number]['id'];
