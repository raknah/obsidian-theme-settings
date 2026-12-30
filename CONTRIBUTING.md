# Contributing

**A problem or an idea**: open an [issue](../../issues). For a problem, say what you did, what happened and what you expected, with your versions of Obsidian and of the plugin and whether you are on a computer, a tablet or a phone. Please leave out anything private from your notes.

**A change to the code**: open an issue first if it is more than a small fix, so that no work is wasted. The source here is written out from a larger project that holds several plugins, so a pull request that is accepted is carried over there and comes back with the next release.

To build and check it you need [Node.js](https://nodejs.org) 24 or later:

```bash
npm ci
npm run check
```

That checks the types, builds the plugin into `dist/` and runs the tests. To try it, copy the files in `dist/` into the folder of the plugin in a test vault, not in the vault with your notes.
