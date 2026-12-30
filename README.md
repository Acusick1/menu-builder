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

## Tests

    npm test
