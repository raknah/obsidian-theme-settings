/**
 * Commands for the theme's settings page (theme-page.ts) and for opening the active theme's CSS file in the
 * system's default editor. Works with whatever theme is active. The one thing that writes: "Make these the defaults" (bakeColours), which copies the
 * theme file to a dated backup first, then writes the colours picked in Style Settings into it.
 */
import { Modal, Notice, Setting, type App, type Plugin } from 'obsidian';
import { bakeDefaults, settingsSectionId, type BakeResult } from '../core/theme-defaults.ts';

interface StyleSettingsManager {
  settings: Record<string, unknown>;
  save(): Promise<void>;
  removeClasses?(): void;
  initClasses?(): void;
}
interface AppInternals {
  setting?: { open(): void; openTabById(id: string): unknown };
  plugins?: { enabledPlugins?: Set<string>; plugins?: Record<string, { settingsManager?: StyleSettingsManager } | undefined> };
  customCss?: { requestLoadTheme?(): void };
  vault: {
    configDir: string;
    getConfig?(key: string): unknown;
    adapter: { exists(p: string): Promise<boolean>; read(p: string): Promise<string>; write(p: string, data: string): Promise<void> };
  };
  openWithDefaultApp?(path: string): void;
  showInFolder?(path: string): void;
}
const STYLE_SETTINGS = 'obsidian-style-settings';

/** Path of the active community theme's CSS, relative to the vault, or null under the default theme. */
export function themeFile(app: App): string | null {
  const a = app as unknown as AppInternals;
  const theme = a.vault.getConfig?.('cssTheme');
  return typeof theme === 'string' && theme ? `${a.vault.configDir}/themes/${theme}/theme.css` : null;
}

/** The theme's CSS in the default editor for .css files (TextEdit, VS Code, ...). */
export async function openThemeFile(app: App): Promise<void> {
  const a = app as unknown as AppInternals;
  const path = themeFile(app);
  if (!path) { new Notice('The default theme is active: it has no file of its own to open.'); return; }
  if (!(await a.vault.adapter.exists(path))) { new Notice(`Could not find ${path}.`); return; }
  if (a.openWithDefaultApp) a.openWithDefaultApp(path);
  else if (a.showInFolder) a.showInFolder(path);
  else new Notice(`The theme file is ${path}.`, 10000);
}

/** The three commands. */
export function registerLook(plugin: Plugin, openPage: () => void): void {
  const cmd = (id: string, name: string, act: () => void) => plugin.addCommand({ id, name, callback: act });
  cmd('open-settings', 'Open the settings of the active theme', openPage);
  cmd('open-theme-file', 'Open the theme file (CSS)', () => void openThemeFile(plugin.app));
  cmd('keep-colours', 'Keep the picked colours in the theme file', () => void bakeColours(plugin.app));
}

/** Style Settings' saved picks for one section, keys without the `section@@` prefix. Live settings if loaded, else its data.json. */
async function picks(app: App, section: string): Promise<{ values: Record<string, unknown>; manager: StyleSettingsManager | null }> {
  const a = app as unknown as AppInternals;
  const manager = a.plugins?.plugins?.[STYLE_SETTINGS]?.settingsManager ?? null;
  let all: Record<string, unknown> = {};
  if (manager) all = manager.settings;
  else {
    const file = `${a.vault.configDir}/plugins/${STYLE_SETTINGS}/data.json`;
    if (await a.vault.adapter.exists(file)) all = JSON.parse(await a.vault.adapter.read(file)) as Record<string, unknown>;
  }
  const values: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(all)) if (k.startsWith(`${section}@@`)) values[k.slice(section.length + 2)] = v;
  return { values, manager };
}

function stamp(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
}

/**
 * "Make these the defaults": the colours picked in Style Settings are written into the theme file
 * (after a dated backup beside it) and then cleared from Style Settings, so the file holds them and
 * every reset arrow returns to them. Asks first; skips anything it cannot place unambiguously.
 */
export async function bakeColours(app: App): Promise<void> {
  const a = app as unknown as AppInternals;
  const path = themeFile(app);
  if (!path || !(await a.vault.adapter.exists(path))) { new Notice('No theme file to write to: the default theme is active.'); return; }
  const css = await a.vault.adapter.read(path);
  const section = settingsSectionId(css);
  if (!section) { new Notice('This theme has no Style Settings section, so there is nothing to make default.'); return; }
  const { values, manager } = await picks(app, section);
  if (!Object.keys(values).length) { new Notice('Nothing to do: every colour is already at its default.'); return; }
  const result = bakeDefaults(css, values);
  if (!result.baked.length) { new Notice(`Nothing could be written: ${result.skipped.map((s) => `${s.key} (${s.reason})`).join('; ')}`, 15000); return; }
  new BakeModal(app, path, result, async () => {
    // The file may have been edited while the dialog was open: the colours go into the text as it is now.
    const now = await a.vault.adapter.read(path), fresh = bakeDefaults(now, values);
    if (fresh.baked.join('\n') !== result.baked.join('\n')) throw new Error('the theme file changed meanwhile, and the colours no longer fit it as listed. Nothing was written; open this again.');
    const backup = path.replace(/\.css$/, `.backup-${stamp()}.css`);
    await a.vault.adapter.write(backup, now);
    await a.vault.adapter.write(path, fresh.css);
    if (manager) {
      for (const k of result.baked) delete manager.settings[`${section}@@${k}`];
      await manager.save();
      manager.removeClasses?.(); manager.initClasses?.();
    } else {
      const file = `${a.vault.configDir}/plugins/${STYLE_SETTINGS}/data.json`;
      const all = JSON.parse(await a.vault.adapter.read(file)) as Record<string, unknown>;
      for (const k of result.baked) delete all[`${section}@@${k}`];
      await a.vault.adapter.write(file, JSON.stringify(all, null, 2));
    }
    a.customCss?.requestLoadTheme?.();
    new Notice(`${result.baked.length} colour${result.baked.length > 1 ? 's are' : ' is'} now the theme's default. Backup: ${backup}`, 10000);
  }).open();
}

/** One-line name of a Style Settings key: "vault-accent@@dark" to "vault-accent, dark". */
function label(key: string): string { return key.replace('@@', ', '); }

class BakeModal extends Modal {
  private readonly path: string;
  private readonly result: BakeResult;
  private readonly go: () => Promise<void>;
  constructor(app: App, path: string, result: BakeResult, go: () => Promise<void>) {
    super(app);
    this.path = path; this.result = result; this.go = go;
  }
  onOpen(): void {
    const { baked, skipped } = this.result;
    this.setTitle('Make these the defaults');
    const el = this.contentEl;
    el.createEl('p', { text: `Writes ${baked.length} colour${baked.length > 1 ? 's' : ''} from Style Settings into ${this.path}, then clears them from Style Settings. A dated copy of the file is saved beside it first.` });
    const list = el.createEl('ul', { cls: 'ctools-bake-list' });
    for (const k of baked) list.createEl('li', { text: label(k) });
    if (skipped.length) {
      el.createEl('p', { text: 'Left in Style Settings (not written):', cls: 'ctools-muted' });
      const s = el.createEl('ul', { cls: 'ctools-bake-list ctools-muted' });
      for (const x of skipped) s.createEl('li', { text: `${label(x.key)}: ${x.reason}` });
    }
    new Setting(el)
      .addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()))
      .addButton((b) => b.setButtonText('Make default').setCta().onClick(async () => {
        b.setDisabled(true);
        try { await this.go(); } catch (e) { console.error(e); new Notice(`Could not write the theme: ${(e as Error).message}`, 0); }
        this.close();
      }));
  }
  onClose(): void { this.contentEl.empty(); }
}
