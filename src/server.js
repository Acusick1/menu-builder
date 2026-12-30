import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALLERGENS } from './allergens.js';
import { buildMenu } from './menu.js';
import { warnings } from './check.js';
import { renderMenuHtml } from './render.js';
import { escape, page } from './html.js';

const EDITOR_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'public', 'editor.js');

const EDITOR_STYLE = `<style>
  body { font-family: system-ui, sans-serif; max-width: 60rem; margin: 1rem auto; padding: 0 1rem; }
  section { border-top: 1px solid #ccc; margin-top: 1rem; }
  ul { list-style: none; padding: 0; }
  .dish { border: 1px solid #ddd; border-radius: 4px; padding: 0.5rem; margin: 0.5rem 0; }
  .dish > div { display: flex; flex-wrap: wrap; gap: 0.75rem; align-items: center; }
  fieldset { border: none; padding: 0.25rem 0 0; display: flex; flex-wrap: wrap; gap: 0.25rem 0.75rem; }
  legend { font-size: 0.85em; color: #555; }
  .moves { margin-left: auto; }
  .toolbar { position: sticky; top: 0; background: white; padding: 0.5rem 0; display: flex; gap: 1rem; align-items: center; }
  .error { color: #b00020; } .warning { color: #8a5300; } .ok { color: #1b6e20; }
</style>`;

function editorPage(name) {
  // Inside a <script> block, escape "<" so a value can't end the block early.
  const allergens = JSON.stringify(Object.keys(ALLERGENS)).replace(/</g, '\\u003c');
  const body = `<p><a href="/">All menus</a></p>
<div class="toolbar"><button id="save" type="button">Save</button><a href="/menus/${name}/print">Print</a><div id="status" role="status"></div></div>
<div id="editor" data-menu="${escape(name)}"></div>
<script type="application/json" id="allergens">${allergens}</script>
<script type="module" src="/editor.js"></script>`;
  return page(`Edit ${name}`, body, EDITOR_STYLE);
}

const MENU_FILE = /^([a-z0-9][a-z0-9-]*)\.json$/;


function menuNames(dir) {
  return readdirSync(dir)
    .map((f) => MENU_FILE.exec(f)?.[1])
    .filter(Boolean)
    .sort();
}

/** The menu's file, or null when the name isn't a menu in this directory. */
function menuFile(dir, name) {
  return menuNames(dir).includes(name) ? join(dir, `${name}.json`) : null;
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

/** Check the menu with the CLI's rules, then write it. Throws, leaving the file alone, if it's invalid. */
function saveMenu(file, raw) {
  const found = warnings(buildMenu(raw));
  const tmp = `${file}.saving`;
  writeFileSync(tmp, JSON.stringify(raw, null, 2) + '\n');
  renameSync(tmp, file);
  return found;
}

// Only answer to names that mean this machine, so a web page on another site
// can't reach the server through DNS rebinding.
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function isLocalHost(header = '') {
  return LOCAL_HOSTS.has(header.replace(/:\d+$/, '').toLowerCase());
}

function decode(segment) {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

export function createApp({ dir }) {
  return createServer(async (req, res) => {
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type });
      res.end(body);
    };
    try {
      await handle(req, send, dir);
    } catch (error) {
      console.error(error);
      if (!res.headersSent) send(500, 'text/plain; charset=utf-8', 'Something went wrong');
    }
  });
}

async function handle(req, send, dir) {
  if (!isLocalHost(req.headers.host)) return send(403, 'text/plain; charset=utf-8', 'Forbidden');
  const { pathname } = new URL(req.url, 'http://localhost');

  if (req.method === 'GET' && pathname === '/') {
    const items = menuNames(dir).map((n) => `<li><a href="/menus/${n}">${escape(n)}</a></li>`);
    return send(200, 'text/html; charset=utf-8', page('Menus', `<h1>Menus</h1><ul>${items.join('')}</ul>`));
  }
  if (req.method === 'GET' && pathname === '/editor.js') {
    return send(200, 'text/javascript; charset=utf-8', readFileSync(EDITOR_SCRIPT));
  }
  const edit = /^\/menus\/([^/]+)$/.exec(pathname);
  if (req.method === 'GET' && edit) {
    const name = decode(edit[1]);
    if (!menuFile(dir, name)) return send(404, 'text/plain; charset=utf-8', 'No such menu');
    return send(200, 'text/html; charset=utf-8', editorPage(name));
  }
  const print = /^\/menus\/([^/]+)\/print$/.exec(pathname);
  if (req.method === 'GET' && print) {
    const file = menuFile(dir, decode(print[1]));
    if (!file) return send(404, 'text/plain; charset=utf-8', 'No such menu');
    let menu;
    try {
      menu = buildMenu(JSON.parse(readFileSync(file, 'utf8')));
    } catch (error) {
      return send(422, 'text/html; charset=utf-8', page('Cannot print', `<h1>This menu can't be printed</h1><p>${escape(error.message)}</p>`));
    }
    return send(200, 'text/html; charset=utf-8', renderMenuHtml(menu));
  }
  const api = /^\/api\/menus\/([^/]+)$/.exec(pathname);
  if (api) {
    const file = menuFile(dir, decode(api[1]));
    if (!file) return send(404, 'text/plain; charset=utf-8', 'No such menu');
    if (req.method === 'GET') return send(200, 'application/json', readFileSync(file, 'utf8'));
    if (req.method === 'PUT') {
      // A cross-site form can't send JSON without the browser asking us first.
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
        return send(415, 'application/json', JSON.stringify({ error: 'Send the menu as JSON' }));
      }
      let found;
      try {
        found = saveMenu(file, JSON.parse(await readBody(req)));
      } catch (error) {
        return send(400, 'application/json', JSON.stringify({ error: error.message }));
      }
      return send(200, 'application/json', JSON.stringify({ warnings: found }));
    }
  }
  send(404, 'text/plain; charset=utf-8', 'Not found');
}
