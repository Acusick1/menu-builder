import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { createApp } from '../src/app.js';

const lunch = {
  title: 'Lunch',
  sections: [{ name: 'Mains', dishes: [{ name: 'Pie', price: 900, allergens: ['milk', 'gluten'], vegetarian: true }] }],
};

const specials = {
  title: 'Specials',
  sections: [{ name: 'Mains', dishes: [{ name: 'Fish & <b>chips</b>', price: 1450, allergens: ['fish', 'gluten'] }] }],
};

let dir, outside, server, base;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'menus-'));
  outside = mkdtempSync(join(tmpdir(), 'outside-'));
  writeFileSync(join(outside, 'secret.json'), JSON.stringify(lunch));
  symlinkSync(join(outside, 'secret.json'), join(dir, 'linked.json'));
  writeFileSync(join(dir, 'lunch.json'), JSON.stringify(lunch));
  writeFileSync(join(dir, 'notes.txt'), 'not a menu');
  writeFileSync(join(dir, 'specials.json'), JSON.stringify(specials));
  server = createApp({ dir });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

// Every test starts from the same lunch menu, whatever the last one saved.
beforeEach(() => writeFileSync(join(dir, 'lunch.json'), JSON.stringify(lunch)));

after(() => {
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true });
  rmSync(outside, { recursive: true });
});

test('home page lists the menu files', async () => {
  const res = await fetch(base + '/');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /href="\/menus\/lunch"/);
  assert.doesNotMatch(html, /notes/);
  assert.doesNotMatch(html, /linked/);
});

test('returns a menu file as JSON', async () => {
  const res = await fetch(base + '/api/menus/lunch');
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), lunch);
});

test('only serves menu files inside the menus directory', async () => {
  for (const path of ['/api/menus/linked', '/api/menus/lunch/print', '/menus/linked', '/menus/linked/print', '/api/menus/dinner', '/api/menus/..%2Fsecret', '/api/menus/notes', '/api/menus/%2Fetc%2Fpasswd']) {
    const res = await fetch(base + path);
    assert.equal(res.status, 404, path);
  }
});

const save = (name, body, headers = {}) =>
  fetch(`${base}/api/menus/${name}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const onDisk = () => JSON.parse(readFileSync(join(dir, 'lunch.json'), 'utf8'));

test('saves a valid menu to its file and reports warnings', async () => {
  const edited = {
    title: 'Lunch',
    sections: [{ name: 'Mains', dishes: [{ name: 'Fish pie', price: 1250, allergens: ['fish', 'milk'] }] }],
  };
  const res = await save('lunch', edited);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { warnings: ['nothing vegetarian on this menu'] });
  assert.deepEqual(onDisk(), edited);
});

test('refuses an invalid menu with its error and leaves the file alone', async () => {
  const bad = {
    title: 'Lunch',
    sections: [{ name: 'Puddings', dishes: [{ name: 'Ice cream', price: 400, allergens: ['milk'], vegan: true }] }],
  };
  const res = await save('lunch', bad);
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'Ice cream: marked vegan but contains an animal product' });
  assert.deepEqual(onDisk(), lunch);
});

test('refuses a body that is not a menu, saying why in plain words', async () => {
  const cases = {
    '[]': 'A menu must be an object',
    '{"title":"Lunch"}': 'A menu needs a list of sections',
    '{"title":"Lunch","sections":[{"name":"Mains"}]}': 'Each section needs a list of dishes',
    '{"title":"Lunch","sections":[{"name":"Mains","dishes":[null]}]}': 'Each dish must be an object',
    '{"title":"Lunch","sections":[{"name":"Mains","dishes":[{"name":"Pie","price":1,"allergens":"milk"}]}]}':
      'Pie: allergens must be a list',
    '{"title":5,"sections":[]}': 'A menu needs a title',
    '{"title":"Lunch","sections":[{"name":"Mains","dishes":[{"name":5,"price":1}]}]}': 'A dish needs a name',
    '{"title":"Lunch","sections":[{"name":["Mains"],"dishes":[]}]}': 'Each section needs a name',
    '{"title":"Lunch","sections":[{"name":"Puds","dishes":[{"name":"Ice","price":1,"allergens":[["milk"]],"vegan":true}]}]}':
      'Ice: each allergen must be a name',
  };
  for (const [body, error] of Object.entries(cases)) {
    const res = await save('lunch', body);
    assert.equal(res.status, 400, body);
    assert.deepEqual(await res.json(), { error }, body);
  }
  const res = await save('lunch', 'not json');
  assert.equal(res.status, 400);
  assert.deepEqual(onDisk(), lunch);
});

test('refuses a save too big to be a menu', async () => {
  const res = await save('lunch', JSON.stringify({ title: 'x'.repeat(2_000_000), sections: [] }));
  assert.equal(res.status, 413);
  assert.deepEqual(onDisk(), lunch);
});

/** Raw request, so tests can set headers fetch won't let us (like Host). */
const raw = (method, path, headers = {}, body = '') =>
  new Promise((resolve, reject) => {
    const req = request(base + path, { method, headers }, (res) => {
      let text = '';
      res.on('data', (c) => (text += c));
      res.on('end', () => resolve({ status: res.statusCode, text }));
    });
    req.on('error', reject);
    req.end(body);
  });

test('refuses saves that a web page on another site could send', async () => {
  const res = await save('lunch', lunch, { 'content-type': 'text/plain' });
  assert.equal(res.status, 415);
  assert.deepEqual(onDisk(), lunch);
});

test('refuses requests addressed to another host name', async () => {
  const res = await raw('GET', '/api/menus/lunch', { host: 'evil.example' });
  assert.equal(res.status, 403);
  const ok = await raw('GET', '/api/menus/lunch', { host: 'localhost' });
  assert.equal(ok.status, 200);
});

test('a badly encoded menu name is just not found', async () => {
  assert.equal((await fetch(base + '/api/menus/%E0%A4%A')).status, 404);
});

test('print page has what the printed menu has', async () => {
  const res = await fetch(base + '/menus/lunch/print');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  const html = await res.text();
  assert.match(html, /<h1>Lunch<\/h1>/);
  assert.match(html, /<h2>Mains<\/h2>/);
  assert.match(html, /Pie \(v\)/);
  assert.match(html, /GL MI/);
  assert.match(html, /£9\.00/);
  assert.match(html, /Allergens: GL gluten, MI milk/);
  assert.match(html, /Please tell us about any allergy before you order\./);
});

test('print page escapes what the kitchen typed', async () => {
  const html = await (await fetch(base + '/menus/specials/print')).text();
  assert.match(html, /Fish &amp; &lt;b&gt;chips&lt;\/b&gt;/);
});

test('print page explains a menu that will not build', async (t) => {
  t.after(() => rmSync(join(dir, 'broken.json')));
  writeFileSync(join(dir, 'broken.json'), JSON.stringify({ title: 'Broken', sections: [{ name: 'A', dishes: [{ name: 'X', price: 1, allergens: ['glutin'] }] }] }));
  const res = await fetch(base + '/menus/broken/print');
  assert.equal(res.status, 422);
  assert.match(await res.text(), /Unknown allergen &quot;glutin&quot;/);
});

test('editor page loads the editor for that menu', async () => {
  const res = await fetch(base + '/menus/lunch');
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /data-menu="lunch"/);
  assert.match(html, /<script type="module" src="\/editor\.js"><\/script>/);
  assert.match(html, /href="\/menus\/lunch\/print"/);
  assert.equal((await fetch(base + '/menus/dinner')).status, 404);
});

test('editor offers exactly the allergens we declare', async () => {
  const html = await (await fetch(base + '/menus/lunch')).text();
  const json = /<script type="application\/json" id="allergens">(.*?)<\/script>/.exec(html)[1];
  assert.deepEqual(JSON.parse(json), [
    'celery', 'gluten', 'crustaceans', 'eggs', 'fish', 'lupin', 'milk',
    'molluscs', 'mustard', 'nuts', 'peanuts', 'sesame', 'soya', 'sulphites',
  ]);
});

test('serves the editor script', async () => {
  const res = await fetch(base + '/editor.js');
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /javascript/);
});
