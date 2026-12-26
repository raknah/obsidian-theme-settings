/**
 * The controls a theme declares in its `@settings` block (the Style Settings format), arranged as pages: each level-1
 * heading is a section, deeper headings are groups inside it. Pure: the parsed block in, sections out. Works with any
 * theme; two extra keys that Style Settings ignores make a page nicer and are optional: `icon` on a heading, and
 * `beside: other-id`, which draws another control on the same row (a heading's size and weight).
 */

export interface ThemeEntry {
  id: string; type: string; title?: string; description?: string; markdown?: boolean;
  level?: number; icon?: string; beside?: string;
  default?: unknown; 'default-light'?: string; 'default-dark'?: string;
  min?: number; max?: number; step?: number; format?: string; opacity?: boolean;
  options?: (string | { label: string; value: string })[]; allowEmpty?: boolean;
}
export interface ThemeRow { entry: ThemeEntry; beside?: ThemeEntry }
export interface ThemeGroup { title: string; desc: string; rows: ThemeRow[] }
export interface ThemeSection { id: string; title: string; desc: string; icon: string; groups: ThemeGroup[] }

const plain = (s: unknown): string => (typeof s === 'string' ? s.replace(/`/g, '').trim() : '');

/** The declared controls as sections with groups. Headings with nothing under them are left out. */
export function themeSections(settings: readonly ThemeEntry[]): ThemeSection[] {
  const byId = new Map(settings.map((e) => [e.id, e]));
  const second = new Set(settings.map((e) => e.beside).filter((x): x is string => !!x && byId.has(x)));
  const out: ThemeSection[] = [];
  const group = (title = '', desc = ''): ThemeGroup => ({ title, desc, rows: [] });
  const open = (e: Partial<ThemeEntry>) => out.push({ id: e.id ?? 'general', title: plain(e.title) || 'General', desc: plain(e.description), icon: e.icon ?? 'sliders-horizontal', groups: [group()] });
  const top = Math.min(...settings.filter((e) => e.type === 'heading').map((e) => e.level ?? 1), Infinity);
  for (const e of settings) {
    if (!e || typeof e.id !== 'string') continue;
    if (e.type === 'heading' && (e.level ?? 1) <= top) { open(e); continue; }
    if (!out.length) open({});
    const s = out[out.length - 1];
    if (e.type === 'heading') { s.groups.push(group(plain(e.title), plain(e.description))); continue; }
    if (second.has(e.id)) continue;
    s.groups[s.groups.length - 1].rows.push({ entry: e, beside: e.beside ? byId.get(e.beside) : undefined });
  }
  for (const s of out) s.groups = s.groups.filter((g) => g.rows.length);
  return out.filter((s) => s.groups.length);
}

/** The keys Style Settings stores a control under: a themed colour has one for each mode. */
export function valueKeys(e: ThemeEntry): string[] {
  return e.type === 'variable-themed-color' ? [`${e.id}@@light`, `${e.id}@@dark`] : e.type === 'info-text' || e.type === 'heading' ? [] : [e.id];
}

/** Every key a section's controls are stored under, for its reset. */
export function sectionKeys(s: ThemeSection): string[] {
  return s.groups.flatMap((g) => g.rows.flatMap((r) => [...valueKeys(r.entry), ...(r.beside ? valueKeys(r.beside) : [])]));
}

/** `#rrggbb` or `#rrggbbaa` split into the colour and its strength in percent (100 when there is none). Null for anything else. */
export function splitHex(v: unknown): { rgb: string; strength: number } | null {
  if (typeof v !== 'string') return null;
  let h = v.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(h)) h = `#${[...h.slice(1)].map((c) => c + c).join('')}`;
  const m = /^(#[0-9a-f]{6})([0-9a-f]{2})?$/.exec(h);
  return m ? { rgb: m[1], strength: m[2] ? Math.round((parseInt(m[2], 16) / 255) * 100) : 100 } : null;
}

/** The reverse of splitHex: full strength is written without the last two digits. */
export function joinHex(rgb: string, strength: number): string {
  const s = Math.max(0, Math.min(100, Math.round(strength)));
  return s >= 100 ? rgb : rgb + Math.round((s / 100) * 255).toString(16).padStart(2, '0');
}

/** Whether the value stored under `key` is something other than what the theme ships. */
export function differs(settings: readonly ThemeEntry[], key: string, value: unknown): boolean {
  if (value === undefined || value === null) return false;
  const [id, mode] = key.split('@@');
  const e = settings.find((x) => x.id === id);
  if (!e) return true;
  const own = mode === 'light' ? e['default-light'] : mode === 'dark' ? e['default-dark'] : e.type === 'class-toggle' ? e.default ?? false : e.default;
  const [a, b] = [splitHex(value), splitHex(own)];
  if (a && b) return a.rgb !== b.rgb || a.strength !== b.strength;
  if (typeof own === 'number') return Number(value) !== own;
  return String(value) !== String(own ?? '');
}
