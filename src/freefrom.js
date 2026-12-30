import { codeFor } from './allergens.js';
import { dishesWithout } from './menu.js';

/**
 * Front of house sheet: which dishes on this menu can be offered to someone
 * avoiding the listed allergens.
 */
export function freeFromSheet(menu, avoid) {
  if (avoid.length === 0) throw new Error('Say which allergens to avoid');
  avoid.forEach(codeFor); // fail on a typo, never silently pass a dish

  const safe = dishesWithout(menu, avoid);
  const lines = [`${menu.title}: without ${avoid.join(', ')}`, ''];
  if (safe.length === 0) lines.push('Nothing on this menu. Ask the kitchen.');
  else lines.push(...safe.map((d) => `- ${d.name}`));
  lines.push('', 'Check with the kitchen about shared equipment.');
  return lines.join('\n');
}
