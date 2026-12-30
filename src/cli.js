import { readFileSync } from 'node:fs';
import { buildMenu } from './menu.js';
import { renderMenu } from './render.js';
import { freeFromSheet } from './freefrom.js';
import { warnings } from './check.js';

const [file, flag, list = ''] = process.argv.slice(2);

if (!file || (flag && flag !== '--without')) {
  console.error('usage: node src/cli.js <menu.json> [--without milk,eggs]');
  process.exit(2);
}

try {
  const menu = buildMenu(JSON.parse(readFileSync(file, 'utf8')));
  for (const warning of warnings(menu)) console.error(`warning: ${warning}`);
  console.log(flag ? freeFromSheet(menu, list.split(',').filter(Boolean)) : renderMenu(menu));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
