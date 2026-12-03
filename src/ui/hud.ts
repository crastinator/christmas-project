import { t } from '../i18n';
import type { HudIndicator, RuleDef } from '../rules/rule';

export class Hud {
  private readonly root: HTMLElement;
  private readonly indicatorBox: HTMLElement;
  private readonly curseList: HTMLElement;
  private readonly curses: HTMLElement;
  private readonly curseToggle: HTMLButtonElement;
  private readonly indicators = new Map<string, { ind: HudIndicator; el: HTMLElement }>();

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud');
    this.indicatorBox = el('div', 'hud-indicators');
    const curses = el('section', 'hud-curses');
    const title = el('h2');
    const label = el('span');
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'hud-curses-toggle';
    const titleText = t('hud.curses');
    label.textContent = titleText;
    toggle.textContent = titleText;
    toggle.setAttribute('aria-expanded', 'false');
    title.append(label, toggle);

    this.curses = curses;
    this.curseToggle = toggle;
    // Clicks from the title button or anywhere in the compact box toggle its descriptions.
    curses.addEventListener('click', () => {
      if (toggle.offsetWidth === 0) return;
      this.toggleCurses();
    });
    this.curseList = el('ul');
    curses.append(title, this.curseList);
    this.root.append(this.indicatorBox, curses);
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** Tab: compact boxes open their descriptions; the full box on large screens folds them away. */
  toggleCurses(): void {
    if (this.curseToggle.offsetWidth === 0) {
      this.curses.classList.toggle('collapsed');
      return;
    }
    const open = this.curses.classList.toggle('open');
    this.curseToggle.setAttribute('aria-expanded', String(open));
  }

  setCurses(defs: readonly RuleDef[]): void {
    this.curseList.replaceChildren();
    if (defs.length === 0) {
      const li = el('li', 'empty');
      li.textContent = t('hud.noCurses');
      this.curseList.append(li);
      return;
    }
    for (const d of defs) {
      const li = el('li');
      const name = el('strong');
      name.textContent = d.day ? `#${d.day} ${t(d.name)}` : t(d.name);
      const desc = el('span');
      desc.textContent = t(d.description);
      li.append(name, desc);
      this.curseList.append(li);
    }
  }

  addIndicator(ind: HudIndicator): () => void {
    if (this.indicators.has(ind.id)) throw new Error(`Duplicate HUD indicator: ${ind.id}`);
    const node = el('div', 'hud-indicator');
    node.dataset['id'] = ind.id;
    node.hidden = true;
    this.indicatorBox.append(node);
    this.indicators.set(ind.id, { ind, el: node });
    return () => {
      node.remove();
      this.indicators.delete(ind.id);
    };
  }

  update(): void {
    for (const { ind, el: node } of this.indicators.values()) {
      const visible = ind.visible();
      if (node.hidden === visible) node.hidden = !visible;
      if (visible) {
        const text = ind.text();
        if (node.textContent !== text) node.textContent = text;
      }
    }
  }
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}
