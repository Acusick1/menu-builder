import { codeFor } from './allergens.js';

const WIDTH = 60;

const price = (pence) => `£${(pence / 100).toFixed(2)}`;

function dishLine(dish) {
  const tag = dish.vegan ? ' (vg)' : dish.vegetarian ? ' (v)' : '';
  const codes = dish.allergens.map(codeFor).sort().join(' ');
  const left = `${dish.name}${tag}${codes ? `  [${codes}]` : ''}`;
  const right = price(dish.price);
  const gap = Math.max(2, WIDTH - left.length - right.length);
  return `${left}${' '.repeat(gap)}${right}`;
}

export function renderMenu(menu) {
  const out = [menu.title.toUpperCase(), '='.repeat(WIDTH)];
  for (const section of menu.sections) {
    out.push('', section.name, ...section.dishes.map(dishLine));
  }
  if (menu.key.length) {
    out.push('', 'Allergens: ' + menu.key.map((k) => `${k.code} ${k.name}`).join(', '));
  }
  out.push('Please tell us about any allergy before you order.');
  return out.join('\n');
}
