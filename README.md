# CartScout

Compares this week's No Frills, Walmart, Superstore, Zehrs and Sobeys flyers against a grocery list and picks the cheapest store.

- `app/` is the whole web app. It is static and has no server. Your edits and prices stay on your phone unless you turn on live sharing.
- `scripts/fetch-flyers.mjs` refreshes `app/data/flyers.json` from an unofficial Flipp feed. If the feed breaks, the last good file is kept.
- `.github/workflows/flyers.yml` runs the refresh Thursday to Sunday and publishes to GitHub Pages.
- Default items, placeholder prices and matching rules are in `app/staples.js`.
- The flyer area is set by `POSTAL_CODE` (default in the script).

Run `npm test` for the tests and `npm start` to open it at http://localhost:8080.

Live sharing uses a Firebase Realtime Database. Its address goes in `app/config.js` and its security rules are in `database.rules.json`. Each shared list is protected only by a random 128-bit code in the invite link.
