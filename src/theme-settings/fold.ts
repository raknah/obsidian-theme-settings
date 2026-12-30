/**
 * On a phone a note may open with its Properties folded, where the theme asks for it (`--theme-fold-properties: 1`): CSS
 * can draw a folded list but not fold one. Only what is on the screen changes: nothing is written, and a list the reader
 * opens stays open until another note is opened in that tab.
 */
export interface Properties { collapsed: boolean; setCollapse(folded: boolean, animate?: boolean): void }
/** What this needs of a note's tab. `metadataEditor` is not in Obsidian's documented interface: without it nothing happens. */
export interface NoteTab { file: { path: string } | null; data?: string | null; metadataEditor?: Properties }

export class FoldedProperties {
  private readonly seen = new WeakMap<object, string>();
  private readonly wanted: () => boolean;
  constructor(wanted: () => boolean) { this.wanted = wanted; }
  opened(tab: NoteTab | null): void {
    const path = tab?.file?.path;
    // Obsidian names the new file first and reads it after; reading it opens or closes the list as it was last time.
    if (!tab || path === undefined || !tab.data || this.seen.get(tab) === path) return;
    this.seen.set(tab, path);
    if (this.wanted() && typeof tab.metadataEditor?.setCollapse === 'function') tab.metadataEditor.setCollapse(true, false);
  }
}
