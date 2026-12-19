import type { StringKey } from '../i18n';

/** A question a rule puts to the player; the world waits until it is answered. */
export interface Prompt {
  /** Who asks, for the dialog's title (e.g. „Sniego senis klausia“). */
  title: StringKey;
  question: StringKey;
  answers: readonly StringKey[];
}

export interface OpenPrompt extends Prompt {
  /** Called once with the index of the chosen answer. */
  onAnswer(index: number): void;
}
