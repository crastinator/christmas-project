import { t, type StringKey } from '../i18n';
import { STACKED_ROOM_MENU } from '../room/frame';
import { QUALITY_LEVELS, type QualityLevel } from '../render/quality';
import type { RuleDef } from '../rules/rule';
import type { VibrationResult, VibrationSupport } from './menuVibration';
import { el } from './dom';
import { curseIcon, icon, type Icon } from './icons';
import { storyStamp } from './storyStamp';

const vibrationMessages: Record<VibrationResult, StringKey> = {
  requested: 'menu.vibrationRequested',
  refused: 'menu.vibrationRefused',
  inactive: 'menu.vibrationInactive',
  disabled: 'menu.vibrationDisabled',
  unsupported: 'menu.vibrationUnsupported',
};

/** One scene in the „Istorija“ list. */
export interface StoryEntry {
  title: StringKey;
  /** Seen already; the rest are listed but locked, so the player sees there is more. */
  seen: boolean;
  /** False when the room it plays in failed to load. */
  playable: boolean;
  watch(): void;
}

export interface MenuHandlers {
  onPlay(): void;
  /** The scenes of the story, in order (prologue, memories). */
  story(): StoryEntry[];
  /** The catalogue's „Išbandyti“: globe 1 with only this curse. */
  onTryCurse(id: string): void;
  volume: number;
  onVolume: (percent: number) => void;
  quality: QualityLevel;
  onQuality: (level: QualityLevel) => void;
  vibration: {
    support: VibrationSupport;
    readonly enabled: boolean;
    setEnabled: (enabled: boolean) => void;
    test: () => VibrationResult;
  };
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
  private readonly settings = button(t('menu.settings'), 'settings-toggle');
  private readonly options = el('section', 'letter room-options');
  private readonly stackedMenu = window.matchMedia(STACKED_ROOM_MENU);
  private lastFocus: HTMLElement | null = null;
  /** cardInset() is read every frame: a layout read only after the card or window changed. */
  private inset: number | null = null;
  private quality: QualityLevel;

  constructor(
    parent: HTMLElement,
    private readonly curses: readonly RuleDef[],
    private readonly handlers: MenuHandlers,
  ) {
    this.quality = handlers.quality;
    const card = el('div', 'letter menu-card');
    const title = el('h1');
    const first = el('span');
    const [line, ...rest] = t('game.title').split(' ');
    first.textContent = line ?? '';
    title.append(first, ' ', rest.join(' '));
    const tagline = el('p', 'tagline');
    tagline.textContent = t('game.tagline');
    this.play = button(t('menu.play'), 'primary');
    const catalog = button(t('menu.curses'));
    const story = button(t('menu.story'));
    const about = button(t('menu.about'));
    this.play.prepend(icon('star'));
    catalog.prepend(icon('map'));
    story.prepend(icon('book'));
    about.prepend(icon('info'));
    const hint = el('p', 'hint');
    hint.textContent = t('menu.globeHint');
    const controls = el('p', 'controls');
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    controls.textContent = t(coarse ? 'menu.controlsTouch' : 'menu.controls');
    const nav = el('nav', 'menu-buttons');
    // „Istorija“ and „Apie“ share a row, so the card is no taller on short phones.
    const pair = el('div', 'menu-pair');
    pair.append(story, about);
    nav.append(this.play, catalog, pair);
    const feedback = el('div', 'menu-feedback');
    feedback.append(volumeSlider(handlers.volume, handlers.onVolume));
    const graphics = button(t('menu.quality'), 'quality-settings');
    graphics.prepend(icon('tune'));
    graphics.setAttribute('aria-haspopup', 'dialog');
    graphics.addEventListener('click', () => {
      this.openQuality();
    });
    feedback.append(graphics);
    if (handlers.vibration.support !== 'no-touch') {
      const vibration = button(t('menu.vibration'), 'vibration-settings');
      vibration.prepend(icon('wind'));
      vibration.setAttribute('aria-haspopup', 'dialog');
      vibration.addEventListener('click', () => {
        this.openVibration();
      });
      feedback.append(vibration);
    }
    card.append(postmark(), title, nav);
    const tools = el('div', 'room-tools');
    const settings = this.settings;
    settings.title = t('menu.settings');
    settings.setAttribute('aria-label', settings.title);
    settings.replaceChildren(icon('tune'));
    this.options.id = 'room-options';
    settings.setAttribute('aria-controls', this.options.id);
    const heading = el('h2');
    heading.textContent = t('menu.settings');
    const help = el('h3');
    help.textContent = t('menu.controlsTitle');
    this.options.append(heading, feedback, help, controls, tagline, hint);
    this.showOptions(false);
    settings.addEventListener('click', () => {
      this.showOptions(this.options.hidden === true);
    });
    tools.append(settings, this.options);
    this.root.append(card, tools);
    const dismiss = (event: Event): void => {
      if (!this.options.hidden && event.target instanceof Node && !tools.contains(event.target)) {
        this.showOptions(false);
      }
    };
    // The click that only closes the sheet must not also pick a globe or toy behind it.
    let closing = false;
    window.addEventListener('pointerdown', (event) => {
      closing = !this.options.hidden && event.target instanceof HTMLCanvasElement;
      dismiss(event);
    });
    window.addEventListener(
      'click',
      (event) => {
        if (closing && event.target instanceof HTMLCanvasElement) event.stopPropagation();
        closing = false;
      },
      true,
    );
    window.addEventListener('focusin', dismiss);

    this.tooltip.hidden = true;
    this.tooltip.setAttribute('role', 'status');
    this.panel.hidden = true;
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    parent.append(this.root, this.panel, this.tooltip);
    const remeasure = (): void => {
      this.inset = null;
    };
    new ResizeObserver(remeasure).observe(card);
    window.addEventListener('resize', remeasure);
    this.stackedMenu.addEventListener('change', remeasure);

    this.play.addEventListener('click', () => {
      this.handlers.onPlay();
    });
    catalog.addEventListener('click', () => {
      this.openCatalog();
    });
    story.addEventListener('click', () => {
      this.openStory();
    });
    about.addEventListener('click', () => {
      this.openAbout();
    });
    this.panel.addEventListener('click', (e) => {
      if (e.target === this.panel) this.closePanel();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      if (!this.panel.hidden) this.closePanel();
      else if (!this.options.hidden) {
        this.showOptions(false);
        this.settings.focus();
      }
    });
    this.play.focus();
  }

  /** Pixels from the card's left edge to the right edge of the screen; 0 when hidden. */
  cardInset(): number {
    if (this.root.hidden) return 0;
    this.inset ??= this.measureInset();
    return this.inset;
  }

  private measureInset(): number {
    const card = this.root.firstElementChild;
    if (!card) return 0;
    const rect = card.getBoundingClientRect();
    // Portrait phones stack the card under the room instead of beside it: nothing to shift.
    if (this.stackedMenu.matches || rect.width > window.innerWidth * 0.6) return 0;
    return Math.max(0, window.innerWidth - rect.left);
  }

  get panelOpen(): boolean {
    return !this.panel.hidden;
  }

  show(): void {
    this.root.hidden = false;
    this.inset = null;
    this.play.focus();
  }

  private showOptions(open: boolean): void {
    this.settings.setAttribute('aria-expanded', String(open));
    this.options.hidden = !open;
    if (open) this.options.scrollTop = 0;
  }

  hide(): void {
    this.showOptions(false);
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
      name.append(curseIcon(d.day), d.day ? `#${d.day} ${t(d.name)}` : t(d.name));
      const desc = el('p');
      desc.textContent = t(d.description);
      li.append(name, desc);
      if (d.task) {
        const task = el('blockquote');
        task.textContent = t('menu.taskSignature', { task: t(d.task) });
        li.append(task);
      }
      const row = el('div', 'curse-try');
      if (d.activation) {
        const from = el('span');
        from.textContent = t('menu.curseIn', { globes: d.activation.globes.join(', ') });
        row.append(from);
      }
      const tryIt = button(t('menu.tryCurse'));
      tryIt.setAttribute('aria-label', t('menu.tryCurseLabel', { name: t(d.name) }));
      tryIt.addEventListener('click', () => {
        this.closePanel();
        this.handlers.onTryCurse(d.id);
      });
      row.append(tryIt);
      li.append(row);
      list.append(li);
    }
    this.openPanel(t('menu.curses'), t('menu.cursesIntro'), list, 'map');
  }

  openStory(): void {
    const list = el('ul', 'story-list');
    for (const entry of this.handlers.story()) {
      const li = el('li');
      const name = el('span');
      name.textContent = t(entry.title);
      li.append(storyStamp(entry.title), name);
      if (entry.seen && entry.playable) {
        const watch = button(t('menu.storyWatch'));
        watch.prepend(icon('play'));
        watch.setAttribute('aria-label', `${t('menu.storyWatch')}: ${t(entry.title)}`);
        watch.addEventListener('click', () => {
          this.closePanel();
          entry.watch();
        });
        li.append(watch);
      } else {
        li.classList.add('locked');
        const locked = el('span', 'story-locked');
        locked.append(
          icon(entry.seen ? 'info' : 'lock'),
          t(entry.seen ? 'menu.storyFailed' : 'menu.storyLocked'),
        );
        li.append(locked);
      }
      list.append(li);
    }
    this.openPanel(t('menu.story'), t('menu.storyIntro'), list, 'book');
  }

  openAbout(): void {
    const body = el('div', 'about-letter');
    for (const key of ['about.story', 'about.challenge', 'about.tech'] as const) {
      const p = el('p');
      p.textContent = t(key);
      body.append(p);
    }
    this.openPanel(t('menu.about'), null, body, 'mail');
  }

  /** The FPS probe may pick a lower profile after the menu is built. */
  setQuality(level: QualityLevel): void {
    this.quality = level;
    // An open quality panel shows the profile now in use.
    for (const input of document.querySelectorAll<HTMLInputElement>('.quality-panel input')) {
      input.checked = input.value === level;
    }
  }

  private openQuality(): void {
    const body = el('div', 'quality-panel');
    body.setAttribute('role', 'radiogroup');
    body.setAttribute('aria-label', t('menu.quality'));
    const names: Record<QualityLevel, StringKey> = {
      low: 'menu.qualityLow',
      medium: 'menu.qualityMedium',
      high: 'menu.qualityHigh',
    };
    for (const level of QUALITY_LEVELS) {
      const label = el('label');
      const input = el('input');
      input.type = 'radio';
      input.name = 'quality';
      input.value = level;
      input.checked = level === this.quality;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        this.quality = level;
        this.handlers.onQuality(level);
      });
      label.append(input, t(names[level]));
      body.append(label);
    }
    const hint = el('p');
    hint.textContent = t('menu.qualityHint');
    body.append(hint);
    this.openPanel(t('menu.quality'), null, body, 'tune');
  }

  private openVibration(): void {
    const vibration = this.handlers.vibration;
    const body = el('div', 'vibration-panel');
    const hint = el('p');
    if (vibration.support !== 'available') {
      hint.textContent = t(
        vibration.support === 'firefox-android'
          ? 'menu.vibrationFirefox'
          : 'menu.vibrationUnsupported',
      );
      body.append(hint);
    } else {
      hint.textContent = t('menu.vibrationHint');
      const test = button(t('menu.vibrationTest'));
      const status = el('p');
      status.setAttribute('role', 'status');
      const setting = toggle('menu.vibration', vibration.enabled, (enabled) => {
        vibration.setEnabled(enabled);
        status.textContent = '';
      });
      test.addEventListener('click', () => {
        status.textContent = t(vibrationMessages[vibration.test()]);
      });
      body.append(setting, hint, test, status);
    }
    this.openPanel(t('menu.vibration'), null, body, 'wind');
  }

  closePanel(): void {
    if (this.panel.hidden) return;
    this.panel.hidden = true;
    this.panel.replaceChildren();
    this.root.inert = false;
    (this.lastFocus ?? this.play).focus();
  }

  private openPanel(title: string, intro: string | null, content: HTMLElement, symbol: Icon): void {
    const active = document.activeElement;
    this.lastFocus = !this.options.hidden
      ? this.settings
      : active instanceof HTMLElement
        ? active
        : null;
    this.showOptions(false);
    this.showTooltip(null);
    const card = el('div', 'letter panel-card');
    const header = el('div', 'letter-head');
    const h = el('h2');
    h.append(icon(symbol), title);
    const close = button(t('menu.close'), 'panel-close');
    close.setAttribute('aria-label', t('menu.close'));
    close.title = t('menu.close');
    close.replaceChildren(icon('close'));
    header.append(h, close);
    const body = el('div', 'letter-body');
    card.append(header, body);
    if (intro) {
      const p = el('p', 'panel-intro');
      p.textContent = intro;
      body.append(p);
    }
    body.append(content);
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

function postmark(): HTMLElement {
  const mark = el('div', 'print-mark');
  mark.append(icon('tree'), t('menu.post'));
  return mark;
}

export function showFatal(parent: HTMLElement, message: string): void {
  const box = el('div', 'start-screen');
  const card = el('div', 'letter error-letter');
  card.textContent = message;
  box.append(card);
  parent.append(box);
}

function volumeSlider(percent: number, onChange: (percent: number) => void): HTMLElement {
  const label = el('label', 'menu-volume');
  const input = el('input');
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.step = '1';
  input.valueAsNumber = percent;
  const amount = el('span');
  amount.setAttribute('aria-hidden', 'true');
  const updateText = (): void => {
    const value = t('menu.soundPercent', { percent: input.valueAsNumber });
    amount.textContent = value;
    input.setAttribute('aria-valuetext', value);
  };
  updateText();
  input.addEventListener('input', () => {
    updateText();
    onChange(input.valueAsNumber);
  });
  label.append(t('menu.sound'), input, amount);
  return label;
}

function toggle(
  key: StringKey,
  checked: boolean,
  onChange: (enabled: boolean) => void,
): HTMLElement {
  const label = el('label');
  const input = el('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => {
    onChange(input.checked);
  });
  label.append(input, t(key));
  return label;
}

function button(label: string, className?: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (className) b.className = className;
  return b;
}
