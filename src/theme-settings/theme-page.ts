/**
 * The active theme's settings as a page of its own, under the theme's name in Settings. A theme cannot add a settings
 * page in Obsidian, so this plugin draws one from the theme's `@settings` block. Style Settings holds and applies the
 * values: both pages change the same thing, and nothing is written into the theme file except by "Make default".
 */
import { App, Notice, Setting, debounce, requireApiVersion } from 'obsidian';
import type ThemeSettingsPlugin from './main.ts';
import { bakeColours, openThemeFile, themeFile } from './look.ts';
import { PagedTab, type Card } from '../shared/pages.ts';
import { differs, joinHex, sectionKeys, splitHex, themeSections, valueKeys, type ThemeEntry, type ThemeSection } from '../core/theme-settings.ts';
import { settingsSectionId } from '../core/theme-defaults.ts';

interface Manager {
  settings: Record<string, unknown>;
  setSetting(section: string, id: string, value: unknown): void;
  clearSetting(section: string, id: string): void;
}
interface StyleSettings { settingsManager?: Manager; settingsList?: { id: string; name: string; settings: ThemeEntry[] }[] }
interface Internals {
  plugins?: { plugins?: Record<string, StyleSettings | undefined> };
  setting?: { openTabById(id: string): unknown };
}

export class ThemeTab extends PagedTab {
  readonly tools: ThemeSettingsPlugin;
  protected readonly prefix = 'tset';
  private section = '';
  private entries: ThemeEntry[] | null = null;

  declare name: string;

  constructor(app: App, plugin: ThemeSettingsPlugin) {
    super(app, plugin);
    this.tools = plugin;
    if (requireApiVersion('1.11.0')) this.icon = 'palette';
    // Obsidian gives a plugin's page the plugin's own name; this one carries the theme's.
    this.name = this.themeName() || plugin.manifest.name;
  }

  private get inner(): Internals { return this.app as unknown as Internals; }
  private get style(): StyleSettings | undefined { return this.inner.plugins?.plugins?.['obsidian-style-settings']; }
  private get manager(): Manager | undefined { return this.style?.settingsManager; }
  private themeName(): string { return this.tools.themeName(); }

  /** Which part of Style Settings is the theme's: read from the theme file, since snippets and plugins have parts too. */
  display(): void {
    void this.read().then(() => super.display());
  }

  private async read(): Promise<void> {
    this.entries = null;
    const file = themeFile(this.app);
    if (!file || !(await this.app.vault.adapter.exists(file))) return;
    this.section = settingsSectionId(await this.app.vault.adapter.read(file)) ?? '';
    this.entries = this.style?.settingsList?.find((x) => x.id === this.section)?.settings ?? null;
  }

  // ---- values -------------------------------------------------------------------------------------

  private get(key: string): unknown { return this.manager?.settings[`${this.section}@@${key}`]; }
  /** Whether a stored value differs from the theme's own. A value set back by hand counts as the original. */
  private isSet(key: string): boolean { return this.entries ? differs(this.entries, key, this.get(key)) : false; }
  private set(key: string, value: unknown): void { this.manager?.setSetting(this.section, key, value); }
  private changed(s: ThemeSection): string[] { return sectionKeys(s).filter((k) => this.isSet(k)); }
  private clear(keys: string[]): void { for (const k of keys) this.manager?.clearSetting(this.section, k); this.display(); }

  // ---- the grid -----------------------------------------------------------------------------------

  protected front(el: HTMLElement): void {
    const theme = this.themeName();
    if (!theme) { el.createDiv({ cls: 'tset-note', text: 'Obsidian’s default theme is active. It has no settings of its own.' }); return; }
    if (!this.manager) {
      el.createDiv({ cls: 'tset-note is-warning', text: 'These settings are kept and applied by the Style Settings plugin, which is off. Turn it on and come back.' });
      new Setting(el).setName('Style Settings').addButton((b) => b.setButtonText('Open community plugins').onClick(() => this.inner.setting?.openTabById('community-plugins')));
      return;
    }
    if (!this.entries) { el.createDiv({ cls: 'tset-note', text: `${theme} does not offer any settings.` }); return; }
    el.createEl('p', { cls: 'tset-intro', text: `How ${theme} looks in this vault. A change shows at once. The theme file is not touched, so every arrow brings back the original.` });
  }

  protected cards(): Card[] {
    if (!this.manager || !this.entries) return [];
    const cards = themeSections(this.entries).map((s): Card => ({
      id: s.id, name: s.title, icon: s.icon, desc: s.desc || s.groups.map((g) => g.title).filter(Boolean).join(', '),
      now: () => { const n = this.changed(s).length; return n ? `${n} changed` : 'As designed'; },
      swatches: () => this.swatches(s),
      draw: (el) => this.drawSection(el, s),
    }));
    const all = themeSections(this.entries).flatMap((s) => this.changed(s));
    cards.push({
      id: 'file', name: 'Theme file', icon: 'file-code', desc: 'Open the file, keep your colours in it, or put everything back.',
      now: () => (all.length ? `${all.length} changed in all` : 'Nothing changed'), draw: (el) => this.drawFile(el, all),
    });
    return cards;
  }

  /** The first colours of a section, as they are now. Only for sections that are mostly about colour. */
  private swatches(s: ThemeSection): string[] {
    const rows = s.groups.flatMap((g) => g.rows);
    const colours = rows.filter((r) => /^variable-(themed-)?color$/.test(r.entry.type));
    if (colours.length < 3 || colours.length * 2 < rows.length) return [];
    const body = getComputedStyle(activeDocument.body);
    return colours.slice(0, 6).map((r) => body.getPropertyValue(`--${r.entry.id}`).trim()).filter(Boolean);
  }

  private drawFile(el: HTMLElement, all: string[]): void {
    new Setting(el).setName('Keep your colours in the file').setDesc('Writes the colours you changed into the theme file, so they become the original. Lists them first and saves a dated copy of the file.')
      .addButton((b) => b.setButtonText('Make default').onClick(() => void bakeColours(this.app)));
    new Setting(el).setName('Open the file').setDesc(themeFile(this.app) ?? '')
      .addButton((b) => b.setButtonText('Open').onClick(() => void openThemeFile(this.app)));
    this.resetRow(el, all, 'Put everything back', 'Every setting on these pages returns to the value in the theme file.');
  }

  /** A reset that asks once more, on the button itself. */
  private resetRow(el: HTMLElement, keys: string[], name: string, desc: string): void {
    if (!keys.length) return;
    let sure = false;
    new Setting(el).setName(name).setDesc(desc).setClass('tset-reset-row').addButton((b) => b.setButtonText('Reset').onClick(() => {
      if (!sure) { sure = true; b.setButtonText(`Reset ${keys.length} setting${keys.length > 1 ? 's' : ''}?`).setWarning(); return; }
      this.clear(keys);
    }));
  }

  // ---- one section ---------------------------------------------------------------------------------

  private drawSection(el: HTMLElement, s: ThemeSection): void {
    for (const g of s.groups) {
      if (g.title) { const h = new Setting(el).setName(g.title).setHeading(); if (g.desc) h.setDesc(g.desc); h.settingEl.addClass('tset-subhead'); }
      for (const r of g.rows) this.drawRow(el, r.entry, r.beside);
    }
    this.resetRow(el, this.changed(s), `Reset ${s.title.toLowerCase()}`, 'Back to the values in the theme file.');
  }

  private drawRow(el: HTMLElement, e: ThemeEntry, beside?: ThemeEntry): void {
    const text = (x?: string) => (x ?? '').replace(/`/g, '');
    if (e.type === 'info-text') { el.createEl('p', { cls: 'tset-lede', text: text(e.description) || text(e.title) }); return; }
    const row = new Setting(el).setName(beside ? text(e.title).replace(/\s+size$/i, '') : text(e.title)).setDesc(text(e.description));
    row.settingEl.addClass('tset-row');
    if (beside) {
      row.settingEl.addClass('is-pair');
      this.control(row, e, text(e.title).split(' ').pop());
      this.control(row, beside, text(beside.title).split(' ').pop());
    } else this.control(row, e);
    const keys = [...valueKeys(e), ...(beside ? valueKeys(beside) : [])];
    row.addExtraButton((b) => {
      const paint = () => { const on = keys.some((k) => this.isSet(k)); b.setDisabled(!on); b.extraSettingsEl.toggleClass('is-idle', !on); };
      b.setIcon('rotate-ccw').setTooltip('Back to the original').onClick(() => { if (keys.some((k) => this.isSet(k))) this.clear(keys); });
      paint();
      this.painters.set(row.settingEl, paint);
    });
  }

  /** Each row's way of refreshing its reset arrow after a change, without redrawing the page under the pointer. */
  private readonly painters = new WeakMap<HTMLElement, () => void>();
  private put(row: Setting, key: string, value: unknown): void { this.set(key, value); this.painters.get(row.settingEl)?.(); }

  /** The controls of a row, apart from its reset arrow, so that they can wrap and the arrow stays put. */
  private values(row: Setting): HTMLElement { return row.controlEl.querySelector<HTMLElement>('.tset-values') ?? row.controlEl.createDiv({ cls: 'tset-values' }); }

  private control(row: Setting, e: ThemeEntry, label = ''): void {
    const now = this.get(e.id) ?? e.default;
    const box = this.values(row);
    switch (e.type) {
      case 'variable-number-slider':
      case 'variable-number': {
        const [min, max, step] = [e.min ?? 0, e.max ?? 100, e.step ?? 1];
        const save = debounce((n: number) => this.put(row, e.id, n), 40, true);
        const wrap = box.createDiv({ cls: 'tset-number' });
        if (label) wrap.createSpan({ cls: 'tset-unit', text: label });
        const range = e.type === 'variable-number-slider' ? wrap.createEl('input', { type: 'range', attr: { min, max, step, 'aria-label': `${e.title ?? e.id}` } }) : null;
        const field = wrap.createEl('input', { type: 'number', cls: 'tset-num', attr: { min, max, step, 'aria-label': `${e.title ?? e.id}, exact value` } });
        wrap.createSpan({ cls: 'tset-unit is-after', text: e.format ?? '' });
        field.value = String(now); if (range) { range.value = String(now); range.oninput = () => { field.value = range.value; save(Number(range.value)); }; }
        field.onchange = () => {
          const n = Number(field.value);
          if (field.value === '' || !Number.isFinite(n) || (range && (n < min || n > max))) { new Notice(`${e.title}: between ${min} and ${max}.`); field.value = String(this.get(e.id) ?? e.default); return; }
          if (range) range.value = String(n);
          this.put(row, e.id, n);
        };
        return;
      }
      case 'variable-color': this.colour(row, e, e.id, e.default, ''); return;
      case 'variable-themed-color':
        this.colour(row, e, `${e.id}@@light`, e['default-light'], 'Light');
        this.colour(row, e, `${e.id}@@dark`, e['default-dark'], 'Dark');
        return;
      case 'class-toggle': row.addToggle((t) => t.setValue(!!now).onChange((v) => this.put(row, e.id, v))); return;
      case 'class-select':
      case 'variable-select': row.addDropdown((d) => {
        for (const o of e.options ?? []) if (typeof o === 'string') d.addOption(o, o); else d.addOption(o.value, o.label);
        d.setValue(String(now ?? '')).onChange((v) => this.put(row, e.id, v));
      }); return;
      case 'variable-text': row.addText((t) => { t.setValue(String(now ?? '')); t.inputEl.addClass('tset-text'); t.inputEl.onchange = () => { if (t.getValue().trim()) this.put(row, e.id, t.getValue().trim()); else this.clear([e.id]); }; }); return;
      default: row.addButton((b) => b.setButtonText('Open Style Settings').onClick(() => this.inner.setting?.openTabById('obsidian-style-settings')));
    }
  }

  /** The colour a variable has now in one mode, for themes that state no default: asked of an element in that mode, read off one drawn pixel. */
  private inUse(id: string, label: string): { rgb: string; strength: number } | null {
    const body = activeDocument.body, outer = body.createDiv({ cls: 'tset-probe' }), el = outer.createDiv();
    el.className = label ? `${body.className.replace(/\btheme-(light|dark)\b/g, '')} theme-${label.toLowerCase()}` : '';
    el.style.color = `var(--${id}, transparent)`; // unknown: the fallback needs no stylesheet, which a window just opened may lack
    const colour = getComputedStyle(el).color;
    outer.remove();
    const c = activeDocument.createElement('canvas').getContext('2d');
    if (!c) return null;
    c.fillStyle = 'rgba(0, 0, 0, 0)'; c.fillStyle = colour; c.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = c.getImageData(0, 0, 1, 1).data;
    return a ? { rgb: `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`, strength: Math.round(a / 2.55) } : null;
  }

  /** A colour, with its strength where the theme lets it be see-through. */
  private colour(row: Setting, e: ThemeEntry, key: string, original: unknown, label: string): void {
    const wrap = this.values(row).createDiv({ cls: 'tset-colour' });
    if (label) wrap.createSpan({ cls: 'tset-unit', text: label });
    const cur = splitHex(this.get(key) ?? original) ?? this.inUse(e.id, label) ?? { rgb: '#808080', strength: 100 };
    const pick = wrap.createEl('input', { type: 'color', attr: { 'aria-label': `${e.title}${label ? `, ${label.toLowerCase()} mode` : ''}` } });
    pick.value = cur.rgb;
    const save = debounce(() => this.put(row, key, joinHex(cur.rgb, cur.strength)), 40, true);
    pick.oninput = () => { cur.rgb = pick.value; save(); };
    if (!e.opacity) return;
    const field = wrap.createEl('input', { type: 'number', cls: 'tset-num is-short', attr: { min: 0, max: 100, step: 1, 'aria-label': `${e.title}${label ? `, ${label.toLowerCase()} mode` : ''}, strength in percent` } });
    field.value = String(cur.strength);
    wrap.createSpan({ cls: 'tset-unit is-after', text: '%' });
    field.onchange = () => {
      const n = Number(field.value);
      if (field.value === '' || !(n >= 0 && n <= 100)) { field.value = String(cur.strength); return; }
      cur.strength = n; save();
    };
  }
}
