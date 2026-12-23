// "Make these the defaults": Style Settings picks written into the theme's own CSS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeDefaults, settingsSectionId } from '../src/core/theme-defaults.ts';

const THEME = `/* The accent: --vault-accent: #000000; in a comment must never change. */
.theme-light {
  --vault-accent: #c8391b;
  --vault-accent-rgb: 200, 57, 27;
  --vault-gold: #d1a12e;   /* gold */
}
.theme-dark {
  --vault-accent: #f26a4b;
  --vault-accent-rgb: 242, 106, 75;
  --vault-gold: #e5b84a;
}
.theme-light, .theme-dark { --twice: #111111; }
.theme-dark { --twice: #222222; }
:root { --plain: #333333; --size: 4px; }
.theme-light { --twice: #444444; }

/* @settings

name: Test
id: testtheme
settings:
  - id: vault-accent
    title: Accent
    type: variable-themed-color
    format: hex
    alt-format:
      - id: vault-accent-rgb
        format: rgb-values
    default-light: '#c8391b'
    default-dark: '#f26a4b'

  - id: vault-gold
    title: Gold
    type: variable-themed-color
    format: hex
    default-light: '#d1a12e'
    default-dark: '#e5b84a'

  - id: twice
    type: variable-themed-color
    default-light: '#444444'
    default-dark: '#222222'

  - id: plain
    type: variable-color
    default: '#333333'

  - id: size
    type: variable-number-slider
    default: 4
*/
`;

test('the section id is read from the @settings block', () => {
  assert.equal(settingsSectionId(THEME), 'testtheme');
  assert.equal(settingsSectionId('.a{}'), null);
});

test('a themed colour is written into its mode block, its rgb twin and its default line, and nothing else', () => {
  const r = bakeDefaults(THEME, { 'vault-accent@@dark': '#E90707' });
  assert.deepEqual(r.baked, ['vault-accent@@dark']);
  assert.deepEqual(r.skipped, []);
  assert.match(r.css, /\.theme-dark \{\n  --vault-accent: #e90707;\n  --vault-accent-rgb: 233, 7, 7;/);
  assert.match(r.css, /\.theme-light \{\n  --vault-accent: #c8391b;\n  --vault-accent-rgb: 200, 57, 27;/);
  assert.match(r.css, /default-dark: '#e90707'/);
  assert.match(r.css, /default-light: '#c8391b'/);
  assert.match(r.css, /in a comment must never change/);
  assert.match(r.css, /--vault-accent: #000000; in a comment/);
});

test('light and dark of the same setting in one go; trailing comments survive', () => {
  const r = bakeDefaults(THEME, { 'vault-gold@@light': '#aabbcc', 'vault-gold@@dark': '#ddeeff' });
  assert.deepEqual(r.baked.sort(), ['vault-gold@@dark', 'vault-gold@@light']);
  assert.match(r.css, /--vault-gold: #aabbcc;   \/\* gold \*\//);
  assert.match(r.css, /--vault-gold: #ddeeff;\n\}/);
  assert.match(r.css, /default-light: '#aabbcc'\n    default-dark: '#ddeeff'/);
});

test('a plain colour is written into its :root declaration and its default', () => {
  const r = bakeDefaults(THEME, { plain: '#123456' });
  assert.deepEqual(r.baked, ['plain']);
  assert.match(r.css, /:root \{ --plain: #123456; --size: 4px; \}/);
  assert.match(r.css, /default: '#123456'/);
});

test('ambiguous, unknown, non-colour and non-colour-setting keys are skipped with a reason and change nothing', () => {
  const r = bakeDefaults(THEME, { 'twice@@light': '#000000', 'nope@@light': '#000000', 'vault-gold@@light': 'red', size: 8 });
  assert.deepEqual(r.baked, []);
  assert.equal(r.skipped.length, 4);
  assert.match(r.skipped.find((s) => s.key === 'twice@@light')!.reason, /declared 2 times/);
  assert.match(r.skipped.find((s) => s.key === 'nope@@light')!.reason, /not a setting/);
  assert.match(r.skipped.find((s) => s.key === 'vault-gold@@light')!.reason, /not a colour value/);
  assert.match(r.skipped.find((s) => s.key === 'size')!.reason, /only colours/);
  assert.equal(r.css, THEME);
});
