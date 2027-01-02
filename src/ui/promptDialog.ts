import { t } from '../i18n';
import type { Prompt } from '../sim/prompt';

/** The answer (0-based) a key press picks, or -1. */
export function answerOfKey(
  e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey' | 'getModifierState'>,
): number {
  // Alt+1, Ctrl+2…: the browser's own shortcuts (switching tabs). AltGr, which types the digits on
  // the Lithuanian layout, may be reported as Ctrl+Alt on Windows.
  if ((e.ctrlKey || e.altKey || e.metaKey) && !e.getModifierState('AltGraph')) return -1;
  return Number(/^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1] ?? 0) - 1;
}

/**
 * A rule's question (src/sim/prompt.ts) as a modal card: the question and one button per answer.
 * Keys 1–9 pick an answer; a click or tap on a button does too. The game reads the choice through
 * `onAnswer` and passes it to the simulation.
 */
export class PromptDialog {
  private readonly root = document.createElement('div');
  private readonly title = document.createElement('p');
  private readonly question = document.createElement('h2');
  private readonly answers = document.createElement('div');
  private readonly card = document.createElement('div');
  private shown: Prompt | null = null;

  constructor(
    parent: HTMLElement,
    private readonly onAnswer: (index: number) => void,
  ) {
    this.root.className = 'pause prompt';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-modal', 'true');
    this.question.id = 'prompt-question';
    this.root.setAttribute('aria-labelledby', 'prompt-question');
    // The touch stick listens on the whole screen; a press on the card must not start a drag.
    this.root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
    });
    const card = this.card;
    card.className = 'letter pause-card prompt-card';
    // Focus goes to the card, not a button: the Space that asked must not answer on its keyup.
    card.tabIndex = -1;
    this.title.className = 'prompt-title';
    this.answers.className = 'prompt-answers';
    card.append(this.title, this.question, this.answers);
    this.root.append(card);
    parent.append(this.root);
    window.addEventListener('keydown', (e) => {
      if (!this.shown || e.repeat) return;
      const i = answerOfKey(e);
      if (i < 0 || i >= this.shown.answers.length) return;
      e.preventDefault();
      this.onAnswer(i);
    });
  }

  /** Shows the open question (or hides the card); call every frame, it only redraws on change. */
  update(prompt: Prompt | null): void {
    if (prompt === this.shown) return;
    this.shown = prompt;
    this.root.hidden = !prompt;
    if (!prompt) return;
    this.title.textContent = t(prompt.title);
    this.question.textContent = t(prompt.question);
    this.answers.replaceChildren(
      ...prompt.answers.map((key, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        const num = document.createElement('span');
        num.className = 'prompt-key';
        num.textContent = String(i + 1);
        num.setAttribute('aria-hidden', 'true');
        b.append(num, document.createTextNode(t(key)));
        b.addEventListener('click', () => {
          this.onAnswer(i);
        });
        return b;
      }),
    );
    this.card.focus();
  }
}
