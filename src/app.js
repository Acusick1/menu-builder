import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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

// Menu names are limited to MENU_FILE's characters, so they are safe in URLs and HTML.
function editorPage(name) {
  // Inside a <script> block, escape "<" so a value can't end the block early.
  const allergens = JSON.stringify(Object.keys(ALLERGENS)).replace(/</g, '\\u003c');
  const body = `<p><a href="/">All menus</a></p>
<div class="toolbar"><button id="save" type="button">Save</button><a href="/menus/${name}/print">Print</a><div id="status" role="status"></div></div>
<div id="editor" data-menu="${name}"></div>
<script type="application/json" id="allergens">${allergens}</script>
<script type="module" src="/editor.js"></script>`;
  return page(`Edit ${name}`, body, EDITOR_STYLE);
}

// Lower-case letters, digits and dashes, like lunch.json or sunday-lunch.json.
const MENU_FILE = /^([a-z0-9][a-z0-9-]*)\.json$/;

// Regular files only: a symlink could point anywhere on the machine.
function menuNames(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => MENU_FILE.exec(entry.name)?.[1])
    .filter(Boolean)
    .sort();
}

/** The menu's file, or null when the name isn't a menu in this directory. */
function menuFile(dir, name) {
  return menuNames(dir).includes(name) ? join(dir, `${name}.json`) : null;
}

const MAX_BODY = 1_000_000; // bytes; a real menu is a few kilobytes

/** The request body as text, or null when it's bigger than any menu should be. */
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size <= MAX_BODY) chunks.push(chunk);
  }
  return size > MAX_BODY ? null : Buffer.concat(chunks).toString('utf8');
}

/** Write via a temporary file, so a crash mid-write can't leave half a menu. */
function writeMenu(file, raw) {
  const tmp = `${file}.${randomUUID()}.saving`;
  writeFileSync(tmp, JSON.stringify(raw, null, 2) + '\n');
  renameSync(tmp, file);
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
      if (!res.headersSent) send(500, TEXT, 'Something went wrong');
    }
  });
}

const TEXT = 'text/plain; charset=utf-8';
const HTML = 'text/html; charset=utf-8';
const JSON_TYPE = 'application/json';

/** Which menu a path is about, and which view of it: /menus/x, /menus/x/print or /api/menus/x. */
function menuRoute(pathname) {
  const match = /^\/(api\/)?menus\/([^/]+?)(\/print)?$/.exec(pathname);
  if (!match || (match[1] && match[3])) return null;
  return { name: decode(match[2]), view: match[1] ? 'api' : match[3] ? 'print' : 'edit' };
}

async function handle(req, send, dir) {
  if (!isLocalHost(req.headers.host)) return send(403, TEXT, 'Forbidden');
  const { pathname } = new URL(req.url, 'http://localhost');
  const sendError = (status, error) => send(status, JSON_TYPE, JSON.stringify({ error }));

  if (req.method === 'GET' && pathname === '/') {
    const items = menuNames(dir).map((n) => `<li><a href="/menus/${n}">${n}</a></li>`);
    return send(200, HTML, page('Menus', `<h1>Menus</h1><ul>${items.join('')}</ul>`));
  }
  if (req.method === 'GET' && pathname === '/editor.js') {
    return send(200, 'text/javascript; charset=utf-8', readFileSync(EDITOR_SCRIPT));
  }

  const route = menuRoute(pathname);
  if (!route) return send(404, TEXT, 'Not found');
  const file = menuFile(dir, route.name);
  if (!file) return send(404, TEXT, 'No such menu');

  if (req.method === 'GET' && route.view === 'edit') return send(200, HTML, editorPage(route.name));
  if (req.method === 'GET' && route.view === 'print') {
    let menu;
    try {
      menu = buildMenu(JSON.parse(readFileSync(file, 'utf8')));
    } catch (error) {
      return send(422, HTML, page('Cannot print', `<h1>This menu can't be printed</h1><p>${escape(error.message)}</p>`));
    }
    return send(200, HTML, renderMenuHtml(menu));
  }
  if (req.method === 'GET' && route.view === 'api') return send(200, JSON_TYPE, readFileSync(file, 'utf8'));
  if (req.method === 'PUT' && route.view === 'api') {
    // A cross-site form can't send JSON without the browser asking us first.
    if (req.headers['content-type']?.split(';')[0].trim() !== JSON_TYPE) {
      return sendError(415, 'Send the menu as JSON');
    }
    const body = await readBody(req);
    if (body === null) return sendError(413, 'That is too big to be a menu');
    let raw, found;
    try {
      raw = JSON.parse(body);
      found = warnings(buildMenu(raw)); // the CLI's rules; throws if the menu wouldn't build
    } catch (error) {
      return sendError(400, error.message);
    }
    writeMenu(file, raw);
    return send(200, JSON_TYPE, JSON.stringify({ warnings: found }));
  }
  send(405, TEXT, 'Method not allowed');
}
