import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMenu, dishesWithout } from '../src/menu.js';
import { makeDish } from '../src/dish.js';
import { renderMenu } from '../src/render.js';

const menu = () =>
  buildMenu({
    title: 'Supper',
    sections: [
      { name: 'Mains', dishes: [{ name: 'Pie', price: 900, allergens: ['milk', 'gluten'] }, { name: 'Dal', price: 800, vegan: true }] },
      { name: 'Puddings', dishes: [] },
    ],
  });

test('drops empty sections and builds the key in code order', () => {
  assert.equal(menu().sections.length, 1);
  assert.deepEqual(menu().key.map((k) => k.code), ['GL', 'MI']);
});

test('filters dishes by allergen', () => {
  assert.deepEqual(dishesWithout(menu(), ['milk']).map((d) => d.name), ['Dal']);
});

test('renders codes, tags and prices', () => {
  const text = renderMenu(menu());
  assert.match(text, /Pie {2}\[GL MI\] +£9\.00/);
  assert.match(text, /Dal \(vg\)/);
});

test('rejects a vegan dish with milk in it', () => {
  assert.throws(() => makeDish({ name: 'Ice', price: 1, allergens: ['milk'], vegan: true }), /animal/);
});

test('rejects a misspelt allergen', () => {
  assert.throws(() => makeDish({ name: 'x', price: 1, allergens: ['glutin'] }), /Unknown allergen/);
});

test('a vegan dish is vegetarian even if the file says otherwise', () => {
  assert.equal(makeDish({ name: 'Dal', price: 1, vegan: true, vegetarian: false }).vegetarian, true);
});
