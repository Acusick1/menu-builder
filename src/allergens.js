// The 14 we have to declare, with the codes used on our printed menus.
export const ALLERGENS = {
  celery: 'CE',
  gluten: 'GL',
  crustaceans: 'CR',
  eggs: 'EG',
  fish: 'FI',
  lupin: 'LU',
  milk: 'MI',
  molluscs: 'MO',
  mustard: 'MU',
  nuts: 'NU',
  peanuts: 'PE',
  sesame: 'SE',
  soya: 'SO',
  sulphites: 'SU',
};

export function codeFor(allergen) {
  if (!Object.hasOwn(ALLERGENS, allergen)) {
    throw new Error(`Unknown allergen "${allergen}"`);
  }
  return ALLERGENS[allergen];
}

export function keyFor(allergens) {
  return [...new Set(allergens)]
    .map((a) => ({ code: codeFor(a), name: a }))
    .sort((a, b) => a.code.localeCompare(b.code));
}
