import { t, type StringKey } from '../i18n';
import { el } from './dom';

/** Part of a subtitle's time spent typing it out; the rest it stands whole. */
const TYPE_SHARE = 0.35;

export interface CutsceneFrame {
  line: StringKey | null;
  /** 0..1 through the current line's time. */
  lineProgress: number;
  /** Black over the picture, 0..1. */
  blackout: number;
  /** The Grinch's note card (prologue). */
  note: boolean;
}

/**
 * What lies over the 3D picture during a cutscene: cinema bars, the subtitle typed out at the
 * bottom, the Grinch's note card, the fade to black and the „Praleisti“ button. A tap on the
 * picture does nothing, so a phone never skips by accident; Esc skips on a keyboard.
 */
export class CutsceneOverlay {
  private readonly root = el('div', 'cutscene');
  private readonly black = el('div', 'cutscene-black');
  private readonly typed = el('span');
  private readonly rest = el('span', 'cutscene-rest');
  private readonly live = el('p', 'sr-only');
  private readonly note = el('div', 'cutscene-note');
  private readonly skipButton = document.createElement('button');
  private shownLine: StringKey | null = null;
  private onSkip: (() => void) | null = null;

  constructor(parent: HTMLElement) {
    this.root.hidden = true;
    const top = el('div', 'cutscene-bar cutscene-bar-top');
    const bottom = el('div', 'cutscene-bar cutscene-bar-bottom');
    const line = el('p', 'cutscene-line');
    line.setAttribute('aria-hidden', 'true');
    line.append(this.typed, this.rest);
    this.live.setAttribute('aria-live', 'polite');

    const text = el('p', 'cutscene-note-text');
    text.textContent = t('prologue.note');
    const sign = el('p', 'cutscene-note-sign');
    sign.textContent = t('prologue.noteSign');
    const ps = el('p', 'cutscene-note-ps');
    ps.textContent = t('prologue.notePs');
    this.note.append(text, sign, ps);
    this.note.setAttribute('aria-hidden', 'true');

    this.skipButton.type = 'button';
    this.skipButton.className = 'cutscene-skip';
    this.skipButton.textContent = t('cutscene.skip');
    this.skipButton.setAttribute('aria-label', t('cutscene.skipLabel'));
    this.skipButton.addEventListener('click', () => {
      this.onSkip?.();
    });
    // The Enter still held from „Žaisti“ repeats on this button, which has just taken the focus.
    this.skipButton.addEventListener('keydown', (e) => {
      if (e.repeat) e.preventDefault();
    });
    this.root.append(this.black, top, bottom, this.note, line, this.live, this.skipButton);
    parent.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.repeat && !this.root.hidden) {
        e.preventDefault();
        // Skipping starts the fly-in at once; the same press must not skip that too.
        e.stopImmediatePropagation();
        this.onSkip?.();
      }
    });
  }

  get open(): boolean {
    return !this.root.hidden;
  }

  /** `blackout`: the scene's first frame, which may be painted before the first update. */
  show(blackout: number, onSkip: () => void): void {
    this.onSkip = onSkip;
    this.shownLine = null;
    this.typed.textContent = '';
    this.rest.textContent = '';
    this.live.textContent = '';
    this.note.classList.remove('shown');
    this.black.style.opacity = blackout.toFixed(3);
    this.root.hidden = false;
    this.skipButton.focus();
  }

  hide(): void {
    this.onSkip = null;
    this.root.hidden = true;
    this.root.classList.remove('playing');
  }

  update(frame: CutsceneFrame): void {
    // From the first frame after show, so the bars slide in instead of appearing.
    this.root.classList.add('playing');
    this.black.style.opacity = frame.blackout.toFixed(3);
    this.note.classList.toggle('shown', frame.note);
    // Read out only while it is on screen.
    this.note.setAttribute('aria-hidden', String(!frame.note));
    if (frame.line !== this.shownLine) {
      this.shownLine = frame.line;
      // Screen readers get the whole line at once; the eyes get it typed.
      this.live.textContent = frame.line ? t(frame.line) : '';
    }
    const text = frame.line ? t(frame.line) : '';
    const shown = Math.ceil(text.length * Math.min(1, frame.lineProgress / TYPE_SHARE));
    // The untyped rest is laid out invisibly, so the line does not reflow as it types.
    this.typed.textContent = text.slice(0, shown);
    this.rest.textContent = text.slice(shown);
  }
}
