import { t } from '../i18n';

export interface PauseHandlers {
  onPause(): void;
  onResume(): void;
  onRespawn(): void;
}

/** The pause button in the HUD corner and the pause card (PLAN §3.18). */
export class PauseMenu {
  private readonly button = document.createElement('button');
  private readonly overlay = el('div', 'menu-panel pause-panel');
  private readonly seedLine = el('p', 'pause-seed');
  private readonly resume: HTMLButtonElement;

  constructor(
    parent: HTMLElement,
    private readonly handlers: PauseHandlers,
  ) {
    this.button.type = 'button';
    this.button.className = 'pause-toggle';
    this.button.textContent = '⏸';
    const label = t('pause.open');
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.hidden = true;
    // The touch stick listens on the whole screen; a press here must not start a drag.
    this.button.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.button.addEventListener('click', () => {
      this.handlers.onPause();
    });

    const card = el('div', 'card panel-card pause-card');
    const title = el('h2');
    title.textContent = t('pause.title');
    this.resume = button(t('pause.resume'), 'primary');
    const respawn = button(t('pause.respawn'));
    const nav = el('nav', 'menu-buttons');
    nav.append(this.resume, respawn);
    const controls = el('p', 'controls');
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    controls.textContent = t(coarse ? 'menu.controlsTouch' : 'menu.controls');
    card.append(title, nav, this.seedLine, controls);
    this.overlay.append(card);
    this.overlay.hidden = true;
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('aria-label', t('pause.title'));
    this.overlay.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.handlers.onResume();
    });
    this.resume.addEventListener('click', () => {
      this.handlers.onResume();
    });
    respawn.addEventListener('click', () => {
      this.handlers.onRespawn();
    });
    parent.append(this.button, this.overlay);
  }

  get open(): boolean {
    return !this.overlay.hidden;
  }

  setPlaying(playing: boolean): void {
    this.button.hidden = !playing;
  }

  show(seed: number): void {
    this.seedLine.textContent = t('pause.seed', { seed });
    this.overlay.hidden = false;
    this.button.hidden = true;
    this.resume.focus();
  }

  hide(): void {
    this.overlay.hidden = true;
    this.button.hidden = false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }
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
