import { codeFor } from './allergens.js';

const ANIMAL = ['crustaceans', 'eggs', 'fish', 'milk', 'molluscs'];
const MEAT_OR_FISH = ['crustaceans', 'fish', 'molluscs'];

export function makeDish(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Each dish must be an object');
  const { name, price, allergens = [], vegan = false, vegetarian = vegan } = raw;
  if (!name) throw new Error('A dish needs a name');
  if (!Array.isArray(allergens)) throw new Error(`${name}: allergens must be a list`);
  if (!Number.isInteger(price) || price < 0) throw new Error(`${name}: bad price`);
  allergens.forEach(codeFor);

  // catch obvious mistakes before they get printed
  if (vegan && allergens.some((a) => ANIMAL.includes(a))) {
    throw new Error(`${name}: marked vegan but contains an animal product`);
  }
  if (vegetarian && allergens.some((a) => MEAT_OR_FISH.includes(a))) {
    throw new Error(`${name}: marked vegetarian but contains fish or shellfish`);
  }

  return { name, price, allergens: [...allergens], vegan, vegetarian };
}
