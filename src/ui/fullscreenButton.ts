import { t } from '../i18n';

const ENTER_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
const EXIT_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>';

/**
 * Fullscreen toggle for touch screens, so the browser's address bar stops eating the phone
 * screen. Hidden where the Fullscreen API is missing (iPhone Safari) and on mouse-only screens,
 * where F11 already exists.
 */
export class FullscreenButton {
  private readonly button = document.createElement('button');

  constructor(parent: HTMLElement) {
    this.button.type = 'button';
    this.button.className = 'fullscreen-toggle';
    this.button.hidden = true;
    parent.append(this.button);
    if (!document.fullscreenEnabled) return;

    let touch = window.matchMedia('(pointer: coarse)').matches;
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !touch) {
        touch = true;
        this.button.hidden = false;
      }
    });
    this.button.hidden = !touch;
    this.button.addEventListener('click', () => {
      const done = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      // Refusals (e.g. a browser policy) only leave the page as it was.
      done.catch(() => undefined);
    });
    document.addEventListener('fullscreenchange', () => {
      this.sync();
    });
    this.sync();
  }

  private sync(): void {
    const full = document.fullscreenElement !== null;
    this.button.innerHTML = full ? EXIT_ICON : ENTER_ICON;
    const label = t(full ? 'fullscreen.exit' : 'fullscreen.enter');
    this.button.setAttribute('aria-label', label);
    this.button.title = label;
  }
}
