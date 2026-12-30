// Smoke test of the built bundle with a stub 'obsidian' module: it loads, registers what it should, and writes nothing.
// It does not prove anything renders in Obsidian.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const THEME = fileURLToPath(new URL('../dist', import.meta.url));

/** A stub Obsidian for the Canvas Tools bundle; `files` is the vault adapter's content, `writes` records every write. */
function toolsHarness(files: Record<string, string>, dir = THEME, theme = '') {
  const calls: string[] = [];
  const writes: string[] = [];
  let saved: unknown = null;
  class Base { constructor(..._a: unknown[]) {} }
  class Component {
    onload() {} onunload() {}
    load() { this.onload(); } unload() { this.onunload(); }
    register() {} registerEvent() {} registerObsidianProtocolHandler() {} registerDomEvent() {} registerInterval() {}
    addChild<T extends Component>(c: T): T { calls.push(`child:${c.constructor.name}`); c.load(); return c; }
    removeChild<T extends Component>(c: T): T { calls.push(`unchild:${c.constructor.name}`); c.unload(); return c; }
  }
  const adapter = {
    exists: async (p: string) => p in files,
    read: async (p: string) => files[p],
    write: async (p: string) => { writes.push(p); },
  };
  class Plugin extends Component {
    manifest = { id: 'some-id', name: 'Some name' };
    app = { loadLocalStorage: () => null, saveLocalStorage() {}, metadataCache: {}, fileManager: {}, vault: { configDir: '.obsidian', adapter, getConfig: () => theme, on: () => ({}) }, workspace: { onLayoutReady: () => calls.push('onLayoutReady'), getLeavesOfType: () => [], on: () => ({}) } };
    async loadData() { return null; }
    async saveData(d: unknown) { saved = d; calls.push('saveData'); }
    addCommand(c: { id: string }) { calls.push(`command:${c.id}`); }
    registerHoverLinkSource() {}
    addSettingTab(t: { name?: string }) { calls.push(t.name ? `settings:${t.name}` : 'settings'); }
    registerEditorExtension() { calls.push('editor-extension'); }
  }
  const obsidian = { Platform: {}, Plugin, Component, requireApiVersion: () => true, PluginSettingTab: Base, Setting: Base, Modal: Base, Notice: Base, TextFileView: Base, setIcon() {}, debounce: (f: unknown) => f, editorInfoField: {} };
  const mod = { exports: {} as Record<string, unknown> };
  const req = (name: string) => {
    if (name === 'obsidian') return obsidian;
    if (name === '@codemirror/view') return { EditorView: { updateListener: { of: (f: unknown) => f } }, ViewPlugin: { fromClass: () => ({}) } };
    throw new Error(`unexpected require ${name}`);
  };
  const activeDocument = { createElement: () => ({ getContext: () => null }), body: null };
  runInNewContext(readFileSync(join(dir, 'main.js'), 'utf-8'), { module: mod, exports: mod.exports, require: req, console, activeDocument, window: {}, document: { body: { removeClass() {}, toggleClass() {} } } });
  const P = mod.exports.default as new () => { onload(): Promise<void>; data: Record<string, unknown>; setPortal(on: boolean): void };
  return { plugin: new P(), calls, writes, saved: () => saved };
}

test('Theme Settings: one page under the active theme\'s name, three commands, nothing saved or written', { skip: !existsSync(join(THEME, 'main.js')) && 'run npm run build first' }, async () => {
  const h = toolsHarness({}, THEME, 'Minimal');
  await h.plugin.onload();
  assert.deepEqual(h.calls.sort(), ['command:keep-colours', 'command:open-settings', 'command:open-theme-file', 'settings:Minimal']);
  assert.deepEqual(h.writes, []);
  assert.equal(h.saved(), null);
  const plain = toolsHarness({}, THEME); // Obsidian's default theme: the plugin's own name
  await plain.plugin.onload();
  assert.ok(plain.calls.includes('settings:Some name'));
  assert.equal(JSON.parse(readFileSync(join(THEME, 'manifest.json'), 'utf-8')).id, 'theme-settings');
});
