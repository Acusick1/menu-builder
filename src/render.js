import { codeFor } from './allergens.js';
import { escape, page } from './html.js';

const WIDTH = 60;

const price = (pence) => `£${(pence / 100).toFixed(2)}`;

const tagFor = (dish) => (dish.vegan ? ' (vg)' : dish.vegetarian ? ' (v)' : '');
const codesFor = (dish) => dish.allergens.map(codeFor).sort().join(' ');
const keyLine = (menu) => 'Allergens: ' + menu.key.map((k) => `${k.code} ${k.name}`).join(', ');
const ALLERGY_NOTE = 'Please tell us about any allergy before you order.';

function dishLine(dish) {
  const tag = tagFor(dish);
  const codes = codesFor(dish);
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
    out.push('', keyLine(menu));
  }
  out.push(ALLERGY_NOTE);
  return out.join('\n');
}

const PRINT_STYLE = `<style>
  body { font-family: Georgia, serif; max-width: 40rem; margin: 2rem auto; }
  h1 { text-align: center; text-transform: uppercase; letter-spacing: 0.1em; }
  li { display: flex; justify-content: space-between; gap: 1rem; }
  ul { list-style: none; padding: 0; }
  .codes { font-size: 0.8em; }
  footer { margin-top: 2rem; font-size: 0.9em; }
  @media print { .no-print { display: none; } body { margin: 0 auto; } }
</style>`;

function dishItem(dish) {
  const codes = codesFor(dish);
  const left = `${escape(dish.name)}${tagFor(dish)}${codes ? ` <span class="codes">[${codes}]</span>` : ''}`;
  return `<li><span>${left}</span><span>${price(dish.price)}</span></li>`;
}

/** The same content as renderMenu, as a page for the browser to print. */
export function renderMenuHtml(menu) {
  const sections = menu.sections.map(
    (s) => `<section><h2>${escape(s.name)}</h2><ul>${s.dishes.map(dishItem).join('')}</ul></section>`,
  );
  const key = menu.key.length ? `<p>${escape(keyLine(menu))}</p>` : '';
  const body = `<p class="no-print"><button onclick="print()">Print</button></p><h1>${escape(menu.title)}</h1>${sections.join('')}<footer>${key}<p>${ALLERGY_NOTE}</p></footer>`;
  return page(menu.title, body, PRINT_STYLE);
}
