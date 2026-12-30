import { makeDish } from './dish.js';
import { keyFor } from './allergens.js';

export function buildMenu({ title, sections }) {
  if (!title) throw new Error('A menu needs a title');
  const built = sections
    .map((section) => ({ name: section.name, dishes: section.dishes.map(makeDish) }))
    .filter((section) => section.dishes.length > 0);

  const used = built.flatMap((s) => s.dishes.flatMap((d) => d.allergens));
  return { title, sections: built, key: keyFor(used) };
}

/** Dishes that are safe for someone avoiding the given allergens. */
export function dishesWithout(menu, avoid) {
  return menu.sections
    .flatMap((s) => s.dishes)
    .filter((d) => !d.allergens.some((a) => avoid.includes(a)));
}
