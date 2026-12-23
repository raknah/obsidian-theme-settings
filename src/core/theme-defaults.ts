/**
 * "Make these the defaults": write colours picked in Style Settings into the theme's own CSS, so
 * the file stays the source of truth and Style Settings' reset arrows return to the new values.
 * Pure: theme text in, theme text out, plus a report. No Obsidian imports.
 *
 * What it can bake, and how it finds it (anything else is skipped and reported, never guessed):
 *   - a `variable-themed-color` setting: its value for each mode is written where the variable is
 *     declared in a rule whose selector is exactly `.theme-light` (or `.theme-dark`); exactly one
 *     such declaration must exist per mode. An `alt-format` of `rgb-values` is rewritten alongside.
 *   - a `variable-color` setting: written where the variable is declared in a rule whose selector is
 *     `:root`, `body` or `.theme-light, .theme-dark`; exactly one such declaration must exist.
 *   Either way the setting's `default`, `default-light` or `default-dark` line in the theme's
 *   `@settings` block is updated to match.
 * Values must be hex colours (#rgb, #rrggbb or #rrggbbaa), which is what Style Settings stores.
 */

export interface BakeResult {
  css: string;
  /** Style Settings keys (without the section prefix) that were written into the file. */
  baked: string[];
  skipped: { key: string; reason: string }[];
}

interface Entry { id: string; type: string; rgbAlt: string[]; start: number; end: number }

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/** The Style Settings section id of the theme (the `id:` line at the top of its @settings block). */
export function settingsSectionId(css: string): string | null {
  const at = css.indexOf('/* @settings');
  if (at < 0) return null;
  const m = /^id:\s*(\S+)\s*$/m.exec(css.slice(at, css.indexOf('*/', at)));
  return m ? m[1] : null;
}

function entries(yaml: string): Map<string, Entry> {
  const out = new Map<string, Entry>();
  const starts: { id: string; at: number }[] = [];
  for (const m of yaml.matchAll(/^  - id:\s*(\S+)\s*$/gm)) starts.push({ id: m[1], at: m.index });
  starts.forEach((s, i) => {
    const end = i + 1 < starts.length ? starts[i + 1].at : yaml.length;
    const body = yaml.slice(s.at, end);
    const type = /^    type:\s*(\S+)/m.exec(body)?.[1] ?? '';
    const rgbAlt = [...body.matchAll(/^      - id:\s*(\S+)\s*\n\s+format:\s*rgb-values\s*$/gm)].map((m) => m[1]);
    out.set(s.id, { id: s.id, type, rgbAlt, start: s.at, end });
  });
  return out;
}

/** The theme's code with comments blanked to spaces, so indices still match the original text. */
function blankComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
}

/**
 * Every declaration of `--name:` in a rule whose selector list includes any of `reach` (so a
 * shared `.theme-light, .theme-dark` rule counts for both modes): where its value is, and the
 * rule's whole selector.
 */
function declarations(blank: string, name: string, reach: string[]): { range: [number, number]; selector: string }[] {
  const found: { range: [number, number]; selector: string }[] = [];
  for (const rule of blank.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = rule[1].trim().replace(/\s+/g, ' ');
    if (!sel.split(',').some((part) => reach.includes(part.trim()))) continue;
    const bodyAt = rule.index + rule[1].length + 1;
    const decl = new RegExp(`(^|[;\\s])(--${name.replace(/[-]/g, '\\-')}\\s*:\\s*)([^;]*?)\\s*;`, 'g');
    for (const d of rule[2].matchAll(decl)) {
      const valueAt = bodyAt + d.index + d[1].length + d[2].length;
      found.push({ range: [valueAt, valueAt + d[3].length], selector: sel });
    }
  }
  return found;
}

function rgbOf(hex: string): string {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).join(', ');
}

/**
 * Write `overrides` (Style Settings keys for this section, without the `section@@` prefix, e.g.
 * `vault-accent@@dark` or `some-colour`) into the theme text.
 */
export function bakeDefaults(css: string, overrides: Record<string, unknown>): BakeResult {
  const at = css.indexOf('/* @settings');
  if (at < 0) return { css, baked: [], skipped: Object.keys(overrides).map((key) => ({ key, reason: 'the theme has no @settings block' })) };
  const close = css.indexOf('*/', at);
  let code = css.slice(0, at);
  let yaml = css.slice(at, close);
  const tail = css.slice(close);
  const baked: string[] = [];
  const skipped: { key: string; reason: string }[] = [];
  const edits: { range: [number, number]; text: string }[] = [];
  const yamlEdits: { entry: Entry; field: string; value: string }[] = [];
  const blank = blankComments(code);
  const table = entries(yaml);

  for (const [key, raw] of Object.entries(overrides)) {
    const [id, mode] = key.split('@@') as [string, string | undefined];
    const entry = table.get(id);
    if (!entry) { skipped.push({ key, reason: 'not a setting of this theme' }); continue; }
    // reach: the rules that could set this variable for that mode; own: the selectors we may edit.
    let reach: string[], own: string[], field: string;
    if (entry.type === 'variable-themed-color' && (mode === 'light' || mode === 'dark')) {
      reach = [`.theme-${mode}`]; own = [`.theme-${mode}`]; field = `default-${mode}`;
    } else if (entry.type === 'variable-color' && mode === undefined) {
      reach = [':root', 'body', '.theme-light', '.theme-dark']; own = [':root', 'body', '.theme-light, .theme-dark']; field = 'default';
    } else { skipped.push({ key, reason: `only colours are written into the file (this is ${entry.type || 'unknown'})` }); continue; }
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!HEX.test(value)) { skipped.push({ key, reason: `not a colour value (${JSON.stringify(raw)})` }); continue; }
    const where = mode ?? 'both modes';
    const problem = (name: string) => {
      const d = declarations(blank, name, reach);
      if (d.length === 0) return { reason: `--${name} is not declared in a ${own.join(' / ')} rule` };
      if (d.length > 1) return { reason: `--${name} is declared ${d.length} times for ${where}; edit the file by hand` };
      if (!own.includes(d[0].selector)) return { reason: `--${name} is set in "${d[0].selector}", shared with the other mode; edit the file by hand` };
      return { range: d[0].range };
    };
    const main = problem(id);
    if (!main.range) { skipped.push({ key, reason: main.reason! }); continue; }
    const alts = entry.rgbAlt.map(problem);
    const badAlt = alts.find((a) => !a.range);
    if (badAlt) { skipped.push({ key, reason: `its rgb twin: ${badAlt.reason}` }); continue; }
    edits.push({ range: main.range, text: value.toLowerCase() });
    for (const a of alts) edits.push({ range: a.range!, text: rgbOf(value) });
    yamlEdits.push({ entry, field, value: value.toLowerCase() });
    baked.push(key);
  }

  // Apply code edits from the end so earlier offsets stay valid.
  edits.sort((a, b) => b.range[0] - a.range[0]);
  for (const e of edits) code = code.slice(0, e.range[0]) + e.text + code.slice(e.range[1]);
  // One rewrite per entry (light and dark may both change), from the end of the block.
  const byEntry = new Map<Entry, { field: string; value: string }[]>();
  for (const y of yamlEdits) byEntry.set(y.entry, [...(byEntry.get(y.entry) ?? []), y]);
  for (const [entry, fields] of [...byEntry].sort((a, b) => b[0].start - a[0].start)) {
    let body = yaml.slice(entry.start, entry.end);
    for (const f of fields) {
      const line = new RegExp(`^    ${f.field}:.*$`, 'm');
      body = line.test(body) ? body.replace(line, `    ${f.field}: '${f.value}'`) : body.replace(/\n*$/, `\n    ${f.field}: '${f.value}'\n\n`);
    }
    yaml = yaml.slice(0, entry.start) + body + yaml.slice(entry.end);
  }
  return { css: code + yaml + tail, baked, skipped };
}
