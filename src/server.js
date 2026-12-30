import { statSync } from 'node:fs';
import { createApp } from './app.js';

const dir = process.argv[2] ?? 'menus';
const port = Number(process.env.PORT ?? 3000);

if (!statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
  console.error(`No menus directory at ${dir}`);
  process.exit(2);
}

// 127.0.0.1 only: there are no logins yet, so nobody else on the network may reach it.
createApp({ dir }).listen(port, '127.0.0.1', () => {
  console.log(`Menus from ${dir} at http://localhost:${port}/`);
});
