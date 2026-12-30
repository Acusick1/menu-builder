# menu-builder

Builds the printed menu from our list of dishes, with allergen codes against each
one and a key at the bottom.

## Run

    node src/cli.js menus/lunch.json > lunch.txt

A menu file has a title and sections, and each dish has a name, a price in pence,
a list of allergens and optional `vegan` / `vegetarian` flags.

We use the 14 allergens that have to be declared. A dish with a spelling we
don't recognise stops the build, on purpose.

For a front of house list of what someone can eat:

    node src/cli.js menus/lunch.json --without milk,eggs

## Edit and print in the browser

    npm start

Then open http://localhost:3000/. It edits the menu files in `menus/`
(or `node src/server.js other/dir`, and `PORT=4000 npm start` for another port).
Menu file names use lower-case letters, digits and dashes, like `sunday-lunch.json`;
other files in the directory are ignored.
Saving checks the menu with the same rules as the build, and won't write a menu
that would fail. Each menu has a print page for the browser's print dialog.

It only listens on this computer: there are no logins yet.

## Tests

    npm test
