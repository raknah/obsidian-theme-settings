# Theme Settings

Gives your [Obsidian](https://obsidian.md) theme a settings page of its own, under its own name: a grid of sections instead of one long list.

**[See it in use](https://raknah.github.io/entropic/theme.html#settings)**: a short film, and the theme it was made for on five real notes.

![The settings of the theme beside a canvas: the connecting lines thicken as a slider moves, bold words change colour, the title grows, and an arrow brings each back](images/theme.gif)

![The settings page of the author's theme, Entropic, in light and dark](images/entropic.jpg)

It works with any theme that supports [Style Settings](https://github.com/mgmeyers/obsidian-style-settings). This is [Minimal](https://github.com/kepano/obsidian-minimal), with nothing set up for it:

![The same page for the Minimal theme](images/minimal.jpg)

[Why a plugin](#why-a-plugin) · [Install](#install) · [Use it](#use-it) · [Commands](#commands) · [For theme authors](#for-theme-authors) · [Limits](#limits) · [Development](#development)

## Why a plugin

An Obsidian theme can only hold CSS, so it cannot draw a settings page. Many themes describe their options in a comment that the Style Settings plugin reads. Theme Settings reads the same comment and draws the page. Style Settings still stores and applies the values, so both must be on.

## Install

Needs Obsidian 1.8.7 or later.

1. Install and turn on **Style Settings** from *Settings > Community plugins > Browse*.
2. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](../../releases/latest).
3. Put them in `<your vault>/.obsidian/plugins/theme-settings/`.
4. Restart Obsidian and turn on **Theme Settings** in *Settings > Community plugins*.

With [BRAT](https://github.com/TfTHacker/obsidian42-brat), use *Add beta plugin* and this repository's address in place of steps 2 and 3.

## Use it

Open *Settings* and look for your theme's name under *Community plugins*. If you change theme, the page changes with it.

- **Each card says what you have changed** in it, and shows its main colours.
- **A change shows at once.**
- **The arrow** beside a changed setting brings back the original.
- **On a phone**, with the theme Entropic, notes open with their properties folded to one line. *Properties open on a phone* turns that off.

![One section, Colour: light and dark side by side](images/colour.jpg)

![Another section, Canvas: sliders, switches and colours](images/canvas.jpg)

The last card is **Theme file**:

![The Theme file section](images/file.jpg)

- **Keep your colours in the file** writes the colours you changed into the theme's own file, so they become the original. It lists them first and saves a dated copy of the file. An update of the theme replaces the file, so do this only with a theme you maintain yourself.
- **Open the file** opens it in your usual editor for `.css` files.
- **Put everything back** resets every setting on these pages.

## Commands

- *Open the settings of the active theme*
- *Open the theme file (CSS)*
- *Keep the picked colours in the theme file*

## For theme authors

You need nothing beyond a normal [Style Settings block](https://github.com/mgmeyers/obsidian-style-settings#readme). First-level headings become the cards, and deeper headings become titles inside them.

A colour without a default shows the colour in use.

## Limits

- Tested with two themes, Entropic and Minimal. If yours looks wrong, please [open an issue](../../issues) and name it.
- On a phone it has been tried on an iPhone simulator only.
- A kind of setting it does not know gets a button that opens Style Settings.
- Nothing goes online.

## Related

- [Entropic](https://github.com/raknah/obsidian-entropic): the theme in the first picture.
- [Canvas Tools](https://github.com/raknah/obsidian-canvas-tools): styles, portals, find, cards that fit their text and more for the canvas.
- [Custom SRS](https://github.com/raknah/obsidian-custom-srs): spaced repetition on your canvases.

## Development

```bash
npm install
npm run check   # types, build, tests
```

The build lands in `dist/`.

## Licence

[MIT](LICENSE)
