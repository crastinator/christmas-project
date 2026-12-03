import { t } from '../i18n';
import type { RuleDef } from '../rules/rule';

export interface MenuHandlers {
  onPlay(): void;
}

/**
 * The menu card over the 3D room (docs/ISTORIJA.md K7, K12b): always-visible buttons, so nobody
 * has to guess that the globe is clickable; panels for the curse catalog and "About".
 */
export class Menu {
  private readonly root = el('div', 'menu');
  private readonly tooltip = el('div', 'room-tooltip');
  private readonly panel = el('div', 'menu-panel');
  private readonly play: HTMLButtonElement;
  private lastFocus: HTMLElement | null = null;

  constructor(
    parent: HTMLElement,
    private readonly curses: readonly RuleDef[],
    private readonly handlers: MenuHandlers,
  ) {
    const card = el('div', 'card menu-card');
    const title = el('h1');
    title.textContent = t('game.title');
    const tagline = el('p', 'tagline');
    tagline.textContent = t('game.tagline');
    this.play = button(t('menu.play'), 'primary');
    const catalog = button(t('menu.curses'));
    const about = button(t('menu.about'));
    const hint = el('p', 'hint');
    hint.textContent = t('menu.globeHint');
    const controls = el('p', 'controls');
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    controls.textContent = t(coarse ? 'menu.controlsTouch' : 'menu.controls');
    const nav = el('nav', 'menu-buttons');
    nav.append(this.play, catalog, about);
    card.append(title, tagline, nav, hint, controls);
    this.root.append(card);

    this.tooltip.hidden = true;
    this.tooltip.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    parent.append(this.root, this.panel, this.tooltip);

    this.play.addEventListener('click', () => {
      this.handlers.onPlay();
    });
    catalog.addEventListener('click', () => {
      this.openCatalog();
    });
    about.addEventListener('click', () => {
      this.openAbout();
    });
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.closePanel();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !this.panel.hidden) this.closePanel();
    });
    this.play.focus();
  }

  /** Pixels from the card's left edge to the right edge of the screen; 0 when hidden. */
  cardInset(): number {
    if (this.root.hidden) return 0;
    const card = this.root.firstElementChild;
    if (!card) return 0;
    const rect = card.getBoundingClientRect();
    // Portrait phones stack the card under the room instead of beside it: nothing to shift.
    if (rect.width > window.innerWidth * 0.6) return 0;
    return Math.max(0, window.innerWidth - rect.left);
  }

  get panelOpen(): boolean {
    return !this.panel.hidden;
  }

  hide(): void {
    this.root.hidden = true;
    this.closePanel();
    this.showTooltip(null);
  }

  showTooltip(text: string | null, x = 0, y = 0): void {
    if (text === null) {
      this.tooltip.hidden = true;
      return;
    }
    this.tooltip.textContent = text;
    this.tooltip.style.left = `${x}px`;
    this.tooltip.style.top = `${y}px`;
    this.tooltip.hidden = false;
  }

  openCatalog(): void {
    const list = el('ul', 'curse-list');
    for (const d of this.curses) {
      const li = el('li');
      const name = el('h3');
      name.textContent = d.day ? `#${d.day} ${t(d.name)}` : t(d.name);
      const desc = el('p');
      desc.textContent = t(d.description);
      li.append(name, desc);
      if (d.task) {
        const task = el('blockquote');
        task.textContent = t('menu.taskSignature', { task: t(d.task) });
        li.append(task);
      }
      list.append(li);
    }
    this.openPanel(t('menu.curses'), t('menu.cursesIntro'), list);
  }

  openAbout(): void {
    const body = el('div');
    for (const key of ['about.story', 'about.challenge', 'about.tech'] as const) {
      const p = el('p');
      p.textContent = t(key);
      body.append(p);
    }
    this.openPanel(t('menu.about'), null, body);
  }

  closePanel(): void {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.panel.replaceChildren();
    this.root.inert = false;
    (this.lastFocus ?? this.play).focus();
  }

  private openPanel(title: string, intro: string | null, content: HTMLElement): void {
    this.lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const card = el('div', 'card panel-card');
    const h = el('h2');
    h.textContent = title;
    card.append(h);
    if (intro) {
      const p = el('p', 'panel-intro');
      p.textContent = intro;
      card.append(p);
    }
    const close = button(t('menu.close'));
    card.append(content, close);
    close.addEventListener('click', () => {
      this.closePanel();
    });
    this.panel.replaceChildren(card);
    this.panel.setAttribute('aria-label', title);
    this.panel.hidden = false;
    // Modal: keyboard focus must not reach the menu buttons behind the panel.
    this.root.inert = true;
    close.focus();
  }
}

export function showFatal(parent: HTMLElement, message: string): void {
  const box = el('div', 'start-screen');
  const card = el('div', 'card');
  card.textContent = message;
  box.append(card);
  parent.append(box);
}

function el(tag: string, className?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  return node;
}

function button(label: string, className?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (className) b.className = className;
  return b;
}
