export function combinedFoodInformation(
  product: {
    allergens?: string[];
    additives?: string[];
    tags?: import('./product-tags.js').ProductTag[];
    groups: {
      options: {
        id: string;
        allergens?: string[];
        additives?: string[];
        tags?: import('./product-tags.js').ProductTag[];
      }[];
    }[];
  },
  optionIds: string[],
) {
  const options = product.groups
    .flatMap((group) => group.options)
    .filter((option) => optionIds.includes(option.id));
  return {
    tags: [
      ...new Set([...(product.tags ?? []), ...options.flatMap((option) => option.tags ?? [])]),
    ],
    allergens: [
      ...new Set([
        ...(product.allergens ?? []),
        ...options.flatMap((option) => option.allergens ?? []),
      ]),
    ],
    additives: [
      ...new Set([
        ...(product.additives ?? []),
        ...options.flatMap((option) => option.additives ?? []),
      ]),
    ],
  };
}
