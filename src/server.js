import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { buildMenu } from './menu.js';
import { warnings } from './check.js';
import { renderMenuHtml } from './render.js';
import { escape, page } from './html.js';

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
