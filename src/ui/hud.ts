import { t } from '../i18n';
import type { Action } from '../input/actions';
import type { HudButton, HudIndicator, RuleDef } from '../rules/rule';
import { el } from './dom';

export class Hud {
  private readonly root: HTMLElement;
  private readonly indicatorBox: HTMLElement;
  private readonly curseList: HTMLElement;
  private readonly curses: HTMLElement;
  private readonly curseToggle: HTMLButtonElement;
  private readonly lineBox = el('div', 'hud-lines');
  private readonly buttonBox = el('div', 'hud-buttons');
  private readonly buttons = new Map<string, { def: HudButton; el: HTMLButtonElement }>();
  private readonly pressed: Action[] = [];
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
    this.lineBox.setAttribute('aria-live', 'polite');
    this.root.append(this.indicatorBox, curses, this.lineBox, this.buttonBox);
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
    const line = ind.style === 'line';
    const node = el('div', line ? 'hud-line' : 'hud-indicator');
    node.dataset['id'] = ind.id;
    node.hidden = true;
    (line ? this.lineBox : this.indicatorBox).append(node);
    this.indicators.set(ind.id, { ind, el: node });
    return () => {
      node.remove();
      this.indicators.delete(ind.id);
    };
  }

  addButton(def: HudButton): () => void {
    if (this.buttons.has(def.id)) throw new Error(`Duplicate HUD button: ${def.id}`);
    const node = document.createElement('button');
    node.type = 'button';
    node.className = 'hud-button';
    node.dataset['id'] = def.id;
    node.hidden = true;
    const key = el('kbd');
    key.textContent = t(def.key);
    key.setAttribute('aria-hidden', 'true');
    node.append(t(def.label), key);
    node.addEventListener('pointerdown', (e) => {
      // Not a stick drag, and no focus left on it (Space must stay the interact key).
      e.stopPropagation();
      e.preventDefault();
      if (e.button === 0) this.pressed.push(def.action);
    });
    node.addEventListener('click', (e) => {
      if (e.detail === 0) this.pressed.push(def.action);
    });
    this.buttonBox.append(node);
    this.buttons.set(def.id, { def, el: node });
    return () => {
      node.remove();
      this.buttons.delete(def.id);
    };
  }

  /** Actions of the buttons pressed since the last call. */
  drain(): Action[] {
    return this.pressed.splice(0);
  }

  update(): void {
    for (const { def, el: node } of this.buttons.values()) {
      const hidden = !def.visible();
      if (node.hidden !== hidden) node.hidden = hidden;
    }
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
