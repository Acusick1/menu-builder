import { makeDish } from './dish.js';
import { keyFor } from './allergens.js';

export function buildMenu(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('A menu must be an object');
  const { title, sections } = raw;
  if (!title || typeof title !== 'string') throw new Error('A menu needs a title');
  if (!Array.isArray(sections)) throw new Error('A menu needs a list of sections');
  for (const section of sections) {
    if (!section || !Array.isArray(section.dishes)) throw new Error('Each section needs a list of dishes');
    if (typeof section.name !== 'string') throw new Error('Each section needs a name');
  }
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
