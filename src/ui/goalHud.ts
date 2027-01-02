import { t, type StringKey } from '../i18n';
import type { RuleDef } from '../rules/rule';
import { MAX_HEARTS, type Simulation } from '../sim/simulation';
import type { Interactable } from '../sim/interact';
import { el } from './dom';
import { curseIcon, icon } from './icons';

/** Seconds a toast stays on screen. */
const TOAST_TIME = 3.2;
let nextGoalListId = 1;

/**
 * Shard counter, goal scraps, interact prompt and short messages (PLAN §3.18). Reads the
 * simulation every frame; never changes it.
 */
export class GoalHud {
  private readonly root = el('div', 'goal-hud');
  private readonly shards = el('div', 'hud-shards');
  private readonly hearts = el('div', 'hud-hearts');
  private shownHearts = -1;
  private readonly quest = el('div', 'hud-quest');
  private readonly goalsToggle = document.createElement('button');
  private readonly list = el('ol', 'hud-goals');
  private readonly prompt = el('div', 'hud-prompt');
  private readonly toasts = el('div', 'hud-toasts');
  private readonly meter = el('div', 'hud-grinch');
  private readonly meterFill = el('span');
  private readonly card = el('section', 'curse-card');
  /** The bell order from the stone, as pictures, kept on screen while the bell goal is open. */
  private readonly bells = el('section', 'hud-bells');
  private stoneRead = false;
  private bellsKey = '';
  private goalsExpanded = false;
  private readonly rows = new Map<string, { li: HTMLElement; count: HTMLElement }>();
  private sim: Simulation | null = null;
  private lastKey = '';
  private unsubscribe: (() => void)[] = [];

  constructor(parent: HTMLElement) {
    this.shards.setAttribute('role', 'status');
    this.toasts.setAttribute('aria-live', 'polite');

    const idNum = nextGoalListId++;
    const titleId = `hud-goals-title-${idNum}`;
    const listId = `hud-goals-list-${idNum}`;

    const goals = el('section', 'hud-goal-box');
    goals.setAttribute('aria-labelledby', titleId);

    const title = el('h2', 'sr-only');
    title.id = titleId;
    title.textContent = t('hud.goals');

    const vitals = el('div', 'hud-vitals');
    const meterLabel = el('strong');
    meterLabel.textContent = t('hud.grinch');
    const bar = el('div', 'hud-grinch-bar');
    bar.append(this.meterFill);
    this.meter.append(meterLabel, bar);
    this.meter.title = t('hud.grinchHint');
    this.meter.setAttribute('role', 'meter');
    this.meter.setAttribute('aria-label', t('hud.grinch'));
    this.meter.setAttribute('aria-valuemin', '0');
    this.meter.setAttribute('aria-valuemax', '100');
    this.meter.setAttribute('aria-valuenow', '0');
    this.hearts.setAttribute('role', 'img');
    const head = el('div', 'hud-goal-head');
    head.append(this.shards, this.hearts);
    vitals.append(head, this.meter);

    this.goalsToggle.type = 'button';
    this.goalsToggle.className = 'hud-goals-toggle';
    const goalLabel = t('hud.goals');
    this.goalsToggle.title = goalLabel;
    this.goalsToggle.setAttribute('aria-label', goalLabel);
    this.goalsToggle.setAttribute('aria-expanded', 'false');
    this.goalsToggle.setAttribute('aria-controls', listId);
    this.goalsToggle.append(icon('lamp'));
    this.list.id = listId;

    // Tapping either the lamp button or the goal scrap opens the full hint; keep focus off
    // pointer taps so Space stays the game interact key.
    this.quest.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
    });
    this.quest.addEventListener('click', () => {
      this.setGoalsExpanded(!this.goalsExpanded);
    });
    this.quest.append(this.goalsToggle, this.list);

    goals.append(title, vitals, this.quest);
    // Portrait phones put the status tags and messages right under the scraps, however tall.
    new ResizeObserver(() => {
      if (this.goalsExpanded || goals.offsetHeight === 0) return;
      parent.style.setProperty('--goals-height', `${goals.offsetHeight}px`);
    }).observe(goals);

    this.card.hidden = true;
    this.card.setAttribute('aria-live', 'assertive');
    this.bells.hidden = true;
    this.bells.setAttribute('aria-live', 'polite');
    // One bottom column, so the card, the bell order and a wrapped prompt stack instead of overlapping.
    const bottom = el('div', 'hud-bottom');
    bottom.append(this.card, this.bells, this.prompt);
    this.root.append(goals, this.toasts, bottom);
    this.prompt.hidden = true;
    parent.append(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
    if (!visible) this.setGoalsExpanded(false);
  }

  private setGoalsExpanded(expanded: boolean): void {
    this.goalsExpanded = expanded;
    this.quest.classList.toggle('explained', expanded);
    this.goalsToggle.setAttribute('aria-expanded', String(expanded));
  }

  attach(sim: Simulation): void {
    for (const off of this.unsubscribe) off();
    this.unsubscribe = messages(sim, (text) => {
      this.toast(text);
    });
    this.unsubscribe.push(
      sim.events.on('stone:read', () => {
        this.stoneRead = true;
      }),
      sim.events.on('shake:peak', (e) => {
        const def = e.curse ? sim.rules.all().find((d) => d.id === e.curse) : undefined;
        if (def) this.showCard(def);
      }),
    );
    this.setGoalsExpanded(false);
    this.card.hidden = true;
    this.card.classList.remove('show');
    this.stoneRead = false;
    this.bellsKey = '';
    this.bells.hidden = true;
    this.prompt.hidden = true;
    this.prompt.classList.remove('hud-prompt-shard');
    this.meterFill.style.width = '0%';
    this.meter.setAttribute('aria-valuenow', '0');
    this.meter.classList.remove('shaking');
    this.shownHearts = -1;
    this.sim = sim;
    this.list.replaceChildren();
    this.rows.clear();
    this.toasts.replaceChildren();
    this.lastKey = '';
    for (const e of sim.goals?.entries ?? []) {
      const li = el('li');
      li.dataset['goal'] = e.def.id;
      const name = el('strong');
      name.textContent = t(e.def.title);
      const count = el('span', 'hud-goal-count');
      const hint = el('p');
      hint.textContent = t(e.def.hint);
      li.append(name, count, hint);
      if (e.def.compactHint) {
        const compactHint = el('p', 'hud-goal-hint-compact');
        compactHint.textContent = t(e.def.compactHint);
        li.append(compactHint);
      }
      this.list.append(li);
      this.rows.set(e.def.id, { li, count });
    }
  }

  toast(text: string): void {
    const node = el('div', 'hud-toast');
    node.textContent = text;
    node.style.animationDuration = `${TOAST_TIME}s`;
    this.toasts.append(node);
    // Keep at most three; the oldest goes first.
    while (this.toasts.childElementCount > 3) this.toasts.firstElementChild?.remove();
    node.addEventListener('animationend', () => {
      node.remove();
    });
  }

  private showCard(def: RuleDef): void {
    const name = def.day ? `#${def.day} ${t(def.name)}` : t(def.name);
    const description = t(def.description);
    const head = el('div', 'curse-card-head');
    const mark = el('i', 'curse-card-mark');
    mark.setAttribute('aria-hidden', 'true');
    mark.append(curseIcon(def.day));
    const kicker = el('p', 'curse-card-kicker');
    kicker.textContent = t('hud.curseCard');
    const h = el('h2');
    h.textContent = name;
    head.append(mark, kicker, h);
    const p = el('p');
    p.textContent = description;
    this.card.replaceChildren(head, p);
    this.card.hidden = false;
    // Restart the animation for a new card.
    this.card.classList.remove('show');
    this.card.getBoundingClientRect();
    this.card.classList.add('show');
  }

  private updateHearts(n: number): void {
    if (n === this.shownHearts) return;
    this.shownHearts = n;
    this.hearts.setAttribute('aria-label', t('hud.hearts', { n, total: MAX_HEARTS }));
    this.hearts.replaceChildren(
      ...Array.from({ length: MAX_HEARTS }, (_, i) => {
        const heart = el('span', i < n ? 'hud-heart' : 'hud-heart lost');
        heart.textContent = '♥';
        heart.setAttribute('aria-hidden', 'true');
        return heart;
      }),
    );
  }

  private updateBells(): void {
    const entry = this.sim?.goals?.entries.find((e) => e.def.kind === 'sequence');
    const st = entry?.runtime.state.kind === 'sequence' ? entry.runtime.state : null;
    const shown = this.stoneRead && entry?.status === 'active' ? st : null;
    const key = shown ? `${shown.order.join(',')}|${shown.step}` : '';
    if (key === this.bellsKey) return;
    this.bellsKey = key;
    this.bells.hidden = shown === null;
    if (!shown) return;
    const title = el('h2');
    title.textContent = t('hud.stoneTitle');
    const list = el('ol');
    shown.order.forEach((size, i) => {
      const li = el('li');
      li.dataset['done'] = String(i < shown.step);
      li.dataset['next'] = String(i === shown.step);
      li.append(bellIcon(size));
      const label = el('span');
      label.textContent = t(SIZE_KEYS[size] ?? 'bell.size0');
      li.append(label);
      list.append(li);
    });
    this.bells.replaceChildren(title, list);
  }

  update(): void {
    const sim = this.sim;
    const goals = sim?.goals;
    if (!sim || !goals) return;
    const m = Math.round(sim.shake.meter() * 100);
    const shaking = sim.shake.phase !== 'idle';
    const fill = shaking ? '100%' : `${m}%`;
    if (this.meterFill.style.width !== fill) {
      this.meterFill.style.width = fill;
      this.meter.setAttribute('aria-valuenow', String(shaking ? 100 : m));
    }
    this.meter.classList.toggle('shaking', shaking);
    this.updateHearts(sim.hearts);
    this.updateBells();
    const focus = sim.focus;
    // A landed shard waits for the elf: the next goal opens only once it is picked up.
    const shardWaiting = goals.shards.some((s) => s.state === 'waiting');
    const hint = shardWaiting && (focus === null || focus.passive === true);
    const key = [
      goals.collected(),
      hint,
      ...goals.entries.map((e) => `${e.status}:${e.runtime.progress().n}`),
      focus?.id ?? '',
    ].join('|');
    if (key === this.lastKey) return;
    this.lastKey = key;
    this.shards.textContent = `✦ ${t('hud.shards', { n: goals.collected(), total: goals.total() })}`;
    for (const e of goals.entries) {
      const row = this.rows.get(e.def.id);
      if (!row) continue;
      row.li.hidden = e.status === 'locked';
      row.li.dataset['status'] = e.status;
      const p = e.runtime.progress();
      row.count.textContent =
        e.status === 'done'
          ? t('goal.done')
          : e.status === 'solved'
            ? t('goal.takeShard')
            : t('goal.progress', { n: p.n, total: p.total });
    }
    this.prompt.hidden = focus === null && !hint;
    this.prompt.classList.toggle('hud-prompt-shard', hint);
    if (hint) {
      this.prompt.textContent = `✦ ${t('hud.shardGo')}`;
    } else if (focus) {
      const keyHint = el('kbd');
      keyHint.textContent = t('act.keyHint');
      this.prompt.replaceChildren(keyHint, document.createTextNode(` ${actionLabel(focus)}`));
    }
  }
}

/** „Paliesti ★“: the verb, and which of several things it means. */
export function actionLabel(item: Interactable): string {
  return item.icon ? `${t(item.verb)} ${item.icon}` : t(item.verb);
}

const SIZE_KEYS = ['bell.size0', 'bell.size1', 'bell.size2'] as const;
const SHAKE_MESSAGES: Record<string, StringKey> = {
  'presents-tumble': 'hud.presentsMoved',
  'bells-swap': 'hud.bellsSwapped',
  'elf-tumble': 'hud.elfTumble',
  'blocks-slide': 'hud.blocksMoved',
  'star-melt': 'hud.starMelted',
  'letter-away': 'hud.letterBlown',
  'plank-slide': 'hud.plankSlide',
  'span-collapse': 'hud.spanCollapse',
  'far-letter-away': 'hud.farLetterAway',
};

/** Short messages for what just happened; returns the unsubscribe functions. */
function messages(sim: Simulation, say: (text: string) => void): (() => void)[] {
  const ev = sim.events;
  return [
    ev.on('lamp:lit', (e) => {
      say(e.lit === e.total ? t('hud.starLit') : t('hud.lampLit', { n: e.lit, total: e.total }));
    }),
    ev.on('shard:spawned', () => {
      say(t('hud.shardAppeared'));
    }),
    ev.on('torch:lit', () => {
      say(t('hud.torchLit'));
    }),
    ev.on('shard:collected', (e) => {
      say(t('hud.shardCollected', { n: e.count, total: e.total }));
    }),
    ev.on('present:pickup', (e) => {
      say(t('hud.presentPicked', { color: t(`present.${e.color}`) }));
    }),
    ev.on('present:delivered', () => {
      say(t('hud.presentDelivered'));
    }),
    ev.on('present:rejected', () => {
      say(t('hud.presentWrong'));
    }),
    ev.on('present:dropped', () => {
      say(t('hud.presentDropped'));
    }),
    ev.on('bell:rung', (e) => {
      const total = sim.goals?.runtime('sequence')?.state.order.length ?? 3;
      if (!e.correct) say(t('hud.bellWrong'));
      else if (e.step === total) say(t('hud.reindeerAwake'));
      else say(t('hud.bellRight', { n: e.step, total }));
    }),
    ev.on('block:cracked', () => {
      say(t('hud.blockCracked'));
    }),
    ev.on('block:broken', (e) => {
      say(t('hud.blockBroken', { n: e.n, total: e.total }));
    }),
    ev.on('star:point', (e) => {
      if (e.lines === 0) say(t('hud.starStart'));
      else if (e.lines === e.total) say(t('hud.starClosed'));
      else say(t('hud.starLine', { n: e.lines, total: e.total }));
    }),
    ev.on('letter:caught', () => {
      say(t('hud.letterCaught'));
      say(`${t('letter.fragment')} ${t('letter.torn')}`);
    }),
    ev.on('fragile:crack', () => {
      say(t('hud.fragileCrack'));
    }),
    ev.on('player:fall', () => {
      say(t('hud.abyssFall'));
    }),
    ev.on('plank:pickup', () => {
      say(t('hud.plankCarried'));
    }),
    ev.on('plank:laid', (e) => {
      say(t('hud.plankLaid', { n: e.n, total: e.total }));
    }),
    ev.on('plank:lost', () => {
      say(t('hud.plankLost'));
    }),
    ev.on('beacon:lit', (e) => {
      say(t('hud.beaconLit', { n: e.lit, total: e.total }));
    }),
    ev.on('letter:taken', () => {
      say(t('letter.fragment2'));
    }),
    ev.on('shake:start', () => {
      say(t('hud.shake'));
    }),
    ev.on('shake:peak', (e) => {
      const key = SHAKE_MESSAGES[e.event ?? ''];
      if (key) say(t(key));
    }),
    // The stone's order is shown as pictures in its own panel (GoalHud.updateBells).
  ];
}

/** A bell drawn at its size (0 small … 2 large), so the order reads at a glance. */
function bellIcon(size: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const px = [18, 26, 36][size] ?? 26;
  svg.setAttribute('width', String(px));
  svg.setAttribute('height', String(px));
  const path = document.createElementNS(ns, 'path');
  path.setAttribute(
    'd',
    'M12 2a1.5 1.5 0 0 1 1.5 1.5v.6A6.5 6.5 0 0 1 18.5 10.5v4.2l2 2.8v1H3.5v-1l2-2.8v-4.2A6.5 6.5 0 0 1 10.5 4.1v-.6A1.5 1.5 0 0 1 12 2Zm-2.5 18.5h5a2.5 2.5 0 0 1-5 0Z',
  );
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}
