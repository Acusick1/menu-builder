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
function parsePrice(text) {
  const t = text.trim().replace(/^£/, '');
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : t;
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}

function markUnsaved() {
  dirty = true;
  status.className = '';
  status.textContent = 'Unsaved changes';
}

function input(label, value, onInput, props = {}) {
  const field = el('input', { value, ...props });
  field.addEventListener('input', () => {
    onInput(field.value);
    markUnsaved();
  });
  return el('label', {}, `${label} `, field);
}

/** A tickbox. Pass redraw when ticking it can change other boxes. */
function checkbox(label, checked, onChange, { disabled = false, redraw = false } = {}) {
  const box = el('input', { type: 'checkbox', checked, disabled });
  box.addEventListener('change', () => {
    onChange(box.checked);
    markUnsaved();
    if (redraw) draw();
  });
  return el('label', { className: 'check' }, box, ` ${label}`);
}

function button(label, onClick, props = {}) {
  const b = el('button', { type: 'button', textContent: label, ...props });
  b.addEventListener('click', () => {
    onClick();
    markUnsaved();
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

function setFlag(dish, key, on) {
  if (on) dish[key] = true;
  else delete dish[key];
}

// A vegan dish is vegetarian too (as in dish.js), so the vegetarian box is ticked
// and locked while vegan is ticked. Unticking vegan leaves the dish vegetarian.
function dietBoxes(dish) {
  const vegan = Boolean(dish.vegan);
  return [
    checkbox('vegetarian', vegan || Boolean(dish.vegetarian), (on) => setFlag(dish, 'vegetarian', on), {
      disabled: vegan,
    }),
    checkbox(
      'vegan',
      vegan,
      (on) => {
        setFlag(dish, 'vegan', on);
        setFlag(dish, 'vegetarian', !on);
      },
      { redraw: true },
    ),
  ];
}

function dishRow(dishes, i) {
  const dish = dishes[i];
  dish.allergens ??= [];
  // Show any allergen the file has that we don't recognise, so it can be unticked.
  const unknown = dish.allergens.filter((a) => !ALLERGENS.includes(a));
  const allergens = [...ALLERGENS, ...unknown].map((a) =>
    checkbox(ALLERGENS.includes(a) ? a : `${a} (not recognised)`, dish.allergens.includes(a), (on) => {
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
      input('£', pounds(dish.price), (v) => (dish.price = parsePrice(v)), { size: 6, inputMode: 'decimal' }),
      ...dietBoxes(dish),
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
  let res;
  try {
    res = await fetch(`/api/menus/${name}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(menu),
    });
  } catch {
    status.className = 'error';
    status.textContent = 'Not saved: the menu app is not running. Start it again, then save.';
    return;
  }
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

try {
  const res = await fetch(`/api/menus/${name}`);
  if (!res.ok) throw new Error(await res.text());
  menu = await res.json();
  if (!Array.isArray(menu.sections)) throw new Error('it has no list of sections');
  draw();
} catch (error) {
  status.className = 'error';
  status.textContent = `Can't open this menu: ${error.message}`;
  document.querySelector('#save').disabled = true;
}
