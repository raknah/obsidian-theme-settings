/**
 * Theme Settings: a settings page for the active theme, under the theme's own
 * name, for any theme that carries a Style Settings block. A theme can only hold CSS, so it cannot draw a page itself.
 * This plugin keeps no settings of its own: Style Settings stores and applies the values.
 */
import { Plugin } from 'obsidian';
import { registerLook } from './look.ts';
import { ThemeTab } from './theme-page.ts';

interface Internals {
  vault: { getConfig?(k: string): unknown };
  setting?: { open(): void; openTabById(id: string): unknown; removeSettingTab?(t: unknown): void };
}

export default class ThemeSettingsPlugin extends Plugin {
  private page: ThemeTab | null = null;

  async onload(): Promise<void> {
    registerLook(this, () => this.openPage());
    this.show();
    // Another theme: the page takes its name.
    this.registerEvent(this.app.workspace.on('css-change', () => { if (this.page?.name !== (this.themeName() || this.manifest.name)) this.show(); }));
  }

  private get inner(): Internals { return this.app as unknown as Internals; }

  /** The active community theme's name, or '' under the default theme. */
  themeName(): string {
    const n = this.inner.vault.getConfig?.('cssTheme');
    return typeof n === 'string' ? n : '';
  }

  private show(): void {
    if (this.page) this.inner.setting?.removeSettingTab?.(this.page);
    this.page = new ThemeTab(this.app, this);
    this.addSettingTab(this.page);
  }

  private openPage(): void {
    this.inner.setting?.open();
    this.inner.setting?.openTabById(this.manifest.id);
  }
}
