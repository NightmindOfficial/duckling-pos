export const productTagDefinitions = [
  { id: 'gluten-free', de: 'Glutenfrei', en: 'Gluten-free' },
  { id: 'lactose-free', de: 'Laktosefrei', en: 'Lactose-free' },
  { id: 'alcohol-free', de: 'Alkoholfrei', en: 'Alcohol-free' },
  { id: 'quinine', de: 'Chininhaltig', en: 'Contains quinine' },
  { id: 'vegetarian', de: 'Vegetarisch', en: 'Vegetarian' },
  { id: 'vegan', de: 'Vegan', en: 'Vegan' },
  { id: 'spicy', de: 'Scharf', en: 'Spicy' },
  { id: 'organic', de: 'Bio', en: 'Organic' },
] as const;
export type ProductTag = (typeof productTagDefinitions)[number]['id'];
