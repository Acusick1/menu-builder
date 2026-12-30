import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMenu } from '../src/menu.js';
import { freeFromSheet } from '../src/freefrom.js';
import { warnings } from '../src/check.js';

const menu = buildMenu({
  title: 'Lunch',
  sections: [{ name: 'Mains', dishes: [{ name: 'Pie', price: 0, allergens: ['gluten'] }, { name: 'pie', price: 5 }] }],
});

test('lists only dishes without the allergen', () => {
  assert.match(freeFromSheet(menu, ['gluten']), /\n- pie\n/);
});

test('a misspelt allergen is an error', () => {
  assert.throws(() => freeFromSheet(menu, ['glutin']), /Unknown/);
});

test('warns about duplicates, missing prices and no veggie option', () => {
  assert.equal(warnings(menu).length, 3);
});
