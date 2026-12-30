// Menu editor. Holds the menu as plain data, redraws the form from it, and
// sends it back as JSON. The server checks it with the same rules as the CLI.

const root = document.querySelector('#editor');
const name = root.dataset.menu;
const ALLERGENS = JSON.parse(document.querySelector('#allergens').textContent);
const status = document.querySelector('#status');

let menu;
let dirty = false;

const pounds = (pence) => (Number.isInteger(pence) ? (pence / 100).toFixed(2) : String(pence ?? ''));

// Whole pounds and pence only. Anything else is sent as typed, and the server refuses it with the dish's name.
function pence(text) {
  const t = text.trim().replace(/^£/, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : t;
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

function changed() {
  dirty = true;
  status.className = '';
  status.textContent = 'Unsaved changes';
}

function input(label, value, onInput, props = {}) {
  const field = el('input', { value, ...props });
  field.addEventListener('input', () => {
    onInput(field.value);
    changed();
  });
  return el('label', {}, `${label} `, field);
}

function checkbox(label, checked, onChange) {
  const box = el('input', { type: 'checkbox', checked });
  box.addEventListener('change', () => {
    onChange(box.checked);
    changed();
  });
  return el('label', { className: 'check' }, box, ` ${label}`);
}

function button(label, onClick, props = {}) {
  const b = el('button', { type: 'button', textContent: label, ...props });
  b.addEventListener('click', () => {
    onClick();
    changed();
    draw();
  });
  return b;
}

/** Up, down and remove buttons for item i of list. */
function moveButtons(list, i, what) {
  const swap = (j) => ([list[i], list[j]] = [list[j], list[i]]);
  return el(
    'span',
    { className: 'moves' },
    button('↑', () => swap(i - 1), { disabled: i === 0, title: `Move ${what} up` }),
    button('↓', () => swap(i + 1), { disabled: i === list.length - 1, title: `Move ${what} down` }),
    button('Remove', () => list.splice(i, 1), { title: `Remove ${what}` }),
  );
}

function flag(dish, key, on) {
  if (on) dish[key] = true;
  else delete dish[key];
}

function dishRow(dishes, i) {
  const dish = dishes[i];
  dish.allergens ??= [];
  const allergens = ALLERGENS.map((a) =>
    checkbox(a, dish.allergens.includes(a), (on) => {
      dish.allergens = on ? [...dish.allergens, a] : dish.allergens.filter((x) => x !== a);
    }),
  );
  return el(
    'li',
    { className: 'dish' },
    el(
      'div',
      {},
      input('Dish', dish.name ?? '', (v) => (dish.name = v), { size: 30 }),
      input('£', pounds(dish.price), (v) => (dish.price = pence(v)), { size: 6, inputMode: 'decimal' }),
      checkbox('vegetarian', Boolean(dish.vegetarian ?? dish.vegan), (on) => flag(dish, 'vegetarian', on)),
      checkbox('vegan', Boolean(dish.vegan), (on) => flag(dish, 'vegan', on)),
      moveButtons(dishes, i, 'dish'),
    ),
    el('fieldset', {}, el('legend', { textContent: 'Allergens' }), ...allergens),
  );
}

function sectionBlock(sections, i) {
  const section = sections[i];
  section.dishes ??= [];
  return el(
    'section',
    {},
    el('h2', {}, input('Section', section.name ?? '', (v) => (section.name = v)), moveButtons(sections, i, 'section')),
    el('ul', {}, ...section.dishes.map((_, j) => dishRow(section.dishes, j))),
    button('Add dish', () => section.dishes.push({ name: '', price: 0, allergens: [] })),
  );
}

function draw() {
  root.replaceChildren(
    input('Title', menu.title ?? '', (v) => (menu.title = v), { size: 30 }),
    ...menu.sections.map((_, i) => sectionBlock(menu.sections, i)),
    button('Add section', () => menu.sections.push({ name: '', dishes: [] })),
  );
}

async function save() {
  status.className = '';
  status.textContent = 'Saving…';
  const res = await fetch(`/api/menus/${name}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(menu),
  });
  const body = await res.json().catch(() => ({ error: `Save failed (${res.status})` }));
  if (!res.ok) {
    status.className = 'error';
    status.textContent = `Not saved: ${body.error}`;
    return;
  }
  dirty = false;
  status.className = body.warnings.length ? 'warning' : 'ok';
  status.replaceChildren(
    'Saved.',
    ...(body.warnings.length ? [el('ul', {}, ...body.warnings.map((w) => el('li', { textContent: `Check: ${w}` })))] : []),
  );
}

document.querySelector('#save').addEventListener('click', save);
window.addEventListener('beforeunload', (event) => {
  if (dirty) event.preventDefault();
});

const res = await fetch(`/api/menus/${name}`);
menu = await res.json();
menu.sections ??= [];
draw();
