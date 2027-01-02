import { t, type StringKey } from '../i18n';
import { icon } from './icons';

const PAUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';

export interface PauseHandlers {
  /** The pause button: opening is a game state change, so the game does it. */
  onOpen(): void;
  onResume(): void;
  onReturnToTree(): void;
  onQuit(): void;
}

/** Pause button (always reachable by touch) and the pause dialog: Tęsti, Grįžti prie eglės, Į meniu. */
export class PauseMenu {
  readonly button = document.createElement('button');
  private readonly root = document.createElement('div');
  private readonly resume: HTMLButtonElement;
  private readonly home: HTMLButtonElement;
  private readonly seedLine = document.createElement('p');
  /** Focus before the dialog opened; given back when it closes. */
  private lastFocus: HTMLElement | null = null;

  constructor(parent: HTMLElement, handlers: PauseHandlers) {
    this.button.type = 'button';
    this.button.className = 'pause-toggle';
    const label = t('pause.open');
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
    this.button.innerHTML = PAUSE_ICON;
    this.button.hidden = true;
    this.button.addEventListener('pointerdown', (e) => {
      // Not a stick drag, and no focus left on it (Space must stay the interact key).
      e.stopPropagation();
      e.preventDefault();
    });
    this.button.addEventListener('click', () => {
      handlers.onOpen();
    });

    this.root.className = 'pause';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    // The touch stick listens on the whole screen; a press on the card must not start a drag.
    this.root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    this.root.addEventListener('click', (e) => {
      if (e.target === this.root) handlers.onResume();
    });
    const card = document.createElement('div');
    card.className = 'letter pause-card';
    const title = document.createElement('h2');
    title.append(icon('moon'), t('pause.title'));
    title.id = 'pause-title';
    this.root.setAttribute('aria-labelledby', 'pause-title');
    this.resume = this.action(t('pause.resume'), () => {
      handlers.onResume();
    });
    this.resume.prepend(icon('play'));
    this.seedLine.className = 'pause-seed';
    const controls = document.createElement('p');
    controls.className = 'pause-controls';
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    controls.textContent = coarse
      ? `${t('menu.controlsTouch')} · ${t('pause.zoomTouch')}`
      : t('menu.controls');
    this.home = this.action(t('pause.tree'), () => {
      handlers.onReturnToTree();
    });
    card.append(
      title,
      this.resume,
      this.home,
      this.action(t('pause.quit'), () => {
        handlers.onQuit();
      }),
      this.seedLine,
      controls,
    );
    this.root.append(card);
    parent.append(this.root, this.button);
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  setButtonVisible(on: boolean): void {
    this.button.hidden = !on;
  }

  /** `home`: the label of the way back to the start (the tree, the campfire). */
  show(seed: number, home: StringKey = 'pause.tree'): void {
    this.seedLine.textContent = t('pause.seed', { seed });
    this.home.textContent = t(home);
    const active = document.activeElement;
    this.lastFocus = active instanceof HTMLElement && active !== this.button ? active : null;
    this.root.hidden = false;
    this.resume.focus();
  }

  hide(): void {
    // Called on every state change; only a visible dialog gives focus back.
    if (this.root.hidden) return;
    this.root.hidden = true;
    const back = this.lastFocus;
    this.lastFocus = null;
    // Back to the game (body), never onto a button: Space and Enter must stay the interact keys.
    if (back && back !== document.body && back.isConnected && back.tagName !== 'BUTTON') {
      back.focus();
    } else if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  }

  private action(label: string, fn: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.addEventListener('click', fn);
    return b;
  }
}
