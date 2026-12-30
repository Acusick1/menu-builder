/** Things worth a second look before printing. These don't stop the build. */
export function warnings(menu) {
  const found = [];
  const seen = new Set();

  for (const section of menu.sections) {
    for (const dish of section.dishes) {
      const key = dish.name.toLowerCase();
      if (seen.has(key)) found.push(`${dish.name} is on the menu twice`);
      seen.add(key);
      if (dish.price === 0) found.push(`${dish.name} has no price`);
    }
  }

  if (!menu.sections.some((s) => s.dishes.some((d) => d.vegetarian))) {
    found.push('nothing vegetarian on this menu');
  }
  return found;
}
