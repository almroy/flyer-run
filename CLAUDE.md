# Working on this app
- Two people use it on iPhones from home-screen icons. The owner is not a developer: explain changes in plain words.
- Pushing to `main` publishes to https://almroy.github.io/flyer-run/ within a minute or two. Never push until `npm test` passes and the app has been opened in a phone-sized browser with no page errors.
- The flyer job also commits to `main`, so pull first.
- When any file in `app/` changes, bump the cache name in `app/sw.js`.
- Do all edits to list data through `change()` in `app/app.js`, or they won't reach the other phone.
- Never rename or reuse item ids in `app/staples.js`: saved ticks and prices are stored under them.
- The live database holds a real family list. Test only on lists you create, and delete them afterwards.
- This repository is public. Never commit invite links, list codes or personal details.
- Flyer page tiles count rows from the bottom. After touching the price match pictures, look at them: automated checks can't tell a wrong picture from a right one.
