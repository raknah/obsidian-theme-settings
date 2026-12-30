/**
 * A settings page as a grid of cards, each opening one section alone with a way back: the shape of the Custom SRS
 * settings, shared by Canvas Tools and Theme Settings. Each draws it under its own prefix, with its own copy of the styles
 * (tools/suite.ts), so a newer one beside an older one is not restyled by it.
 */
import { PluginSettingTab, setIcon } from 'obsidian';

export interface Card {
  id: string; name: string; icon: string; desc: string;
  /** What is set now, in a few words. */
  now?: () => string;
  /** A switch on the card itself, for a tool that can be off. */
  toggle?: { on: boolean; set: (v: boolean) => Promise<void> };
  /** Colours shown on the card. */
  swatches?: () => string[];
  draw: (el: HTMLElement) => void;
  /** The heading it stands under in the grid; cards of one group follow each other. */
  group?: string;
  /** Take this section's options back to the defaults. */
  reset?: () => Promise<void>;
}

export abstract class PagedTab extends PluginSettingTab {
  private open: string | null = null;
  /** What the plugin's classes begin with. */
  protected abstract readonly prefix: string;
  private k(name: string): string { return `${this.prefix}-${name}`; }

  /** The cards, read afresh at every draw. */
  protected abstract cards(): Card[];
  /** What stands above the grid. */
  protected abstract front(el: HTMLElement): void;

  hide(): void { this.open = null; super.hide(); }

  private scroller(): HTMLElement | null {
    let el: HTMLElement | null = this.containerEl;
    while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
    return el;
  }

  display(): void {
    const el = this.containerEl;
    const sc = el.childElementCount ? this.scroller() : null;
    const keep = sc?.scrollTop ?? 0;
    el.empty();
    el.addClass(this.k('settings'));
    const cards = this.cards();
    const card = cards.find((c) => c.id === this.open);
    if (card) this.drawOne(el, card); else this.drawGrid(el, cards);
    if (sc && keep) window.requestAnimationFrame(() => { sc.scrollTop = keep; });
  }

  /** Show one section, or the grid. */
  go(id: string | null): void {
    this.open = id;
    this.display();
    const sc = this.scroller();
    if (sc) sc.scrollTop = 0;
  }

  private drawOne(el: HTMLElement, card: Card): void {
    const head = el.createDiv({ cls: this.k('head') });
    const back = head.createEl('button', { cls: this.k('back'), attr: { 'aria-label': 'All sections' } });
    setIcon(back.createSpan(), 'chevron-left');
    back.createSpan({ text: 'All sections' });
    back.onclick = () => this.go(null);
    const title = head.createDiv({ cls: this.k('title') });
    setIcon(title.createSpan({ cls: this.k('title-icon') }), card.icon);
    title.createSpan({ text: card.name });
    if (card.toggle) this.switch(head, card);
    el.createEl('p', { cls: this.k('lede'), text: card.desc });
    const body = el.createDiv({ cls: this.k('body') });
    if (card.toggle && !card.toggle.on) body.createDiv({ cls: this.k('note'), text: 'This tool is off. Turn it on to change its options.' });
    else card.draw(body);
    const { reset } = card;
    if (!reset || (card.toggle && !card.toggle.on)) return;
    const b = el.createEl('button', { cls: this.k('reset') });
    setIcon(b.createSpan(), 'rotate-ccw');
    b.createSpan({ text: 'Back to the defaults' });
    b.onclick = async () => { await reset(); this.display(); };
  }

  private drawGrid(el: HTMLElement, cards: Card[]): void {
    this.front(el);
    let grid: HTMLElement | null = null, group: string | undefined;
    for (const c of cards) {
      if (!grid || c.group !== group) {
        group = c.group;
        // Not an <h3>: Obsidian's directory takes no heading made by hand in a settings tab.
        if (group) el.createDiv({ cls: this.k('group'), text: group, attr: { role: 'heading', 'aria-level': '3' } });
        grid = el.createDiv({ cls: this.k('grid') });
      }
      const box = grid.createDiv({ cls: `${this.k('card')}${c.toggle && !c.toggle.on ? ' is-off' : ''}` });
      const top = box.createDiv({ cls: this.k('card-top') });
      setIcon(top.createSpan({ cls: this.k('card-icon') }), c.icon);
      // The name is the button; a click anywhere else on the card does the same. The switch stays a control of its own.
      const name = top.createEl('button', { cls: this.k('card-name'), text: c.name });
      name.onclick = (e) => { e.stopPropagation(); this.go(c.id); };
      if (c.toggle) this.switch(top, c);
      box.createDiv({ cls: this.k('card-desc'), text: c.desc });
      const foot = box.createDiv({ cls: this.k('card-now') });
      for (const s of c.swatches?.() ?? []) foot.createSpan({ cls: this.k('swatch') }).style.setProperty(`--${this.k('swatch')}`, s);
      foot.createSpan({ text: c.toggle && !c.toggle.on ? 'Off' : c.now?.() ?? '' });
      box.onclick = () => this.go(c.id);
    }
  }

  private switch(el: HTMLElement, c: Card): void {
    const t = c.toggle!;
    const box = el.createDiv({ cls: `checkbox-container ${this.k('switch')}${t.on ? ' is-enabled' : ''}`, attr: { role: 'switch', tabindex: '0', 'aria-checked': String(t.on), 'aria-label': `${c.name}: ${t.on ? 'on' : 'off'}` } });
    const flip = async (e: Event) => { e.stopPropagation(); e.preventDefault(); await t.set(!t.on); this.display(); };
    box.onclick = (e) => void flip(e);
    box.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') void flip(e); };
  }
}
