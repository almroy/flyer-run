# Flyer Run

Compares this week's No Frills, Walmart and Superstore flyers against a grocery list and picks the cheapest store.

- `app/` is the whole web app. It is static and has no server. Your edits and prices stay on your phone.
- `scripts/fetch-flyers.mjs` refreshes `app/data/flyers.json` from an unofficial Flipp feed. If the feed breaks, the last good file is kept.
- `.github/workflows/flyers.yml` runs the refresh Thursday to Sunday and publishes to GitHub Pages.
- Default items, placeholder prices and matching rules are in `app/staples.js`.
- The flyer area is set by `POSTAL_CODE` (default in the script).

Run `npm test` for the tests and `npm start` to open it at http://localhost:8080.
