import mitt from 'mitt';
import { FixedLoop } from '../core/loop';
import '../style.css';
import type { Events } from '../events/bus';
import type { GoalEntry } from '../goals/goals';
import type { GoalDef, GoalStatus } from '../goals/types';
import { lt, type StringKey } from '../i18n/lt';
import type { HudIndicator, RuleDef } from '../rules/rule';
import type { Simulation } from '../sim/simulation';
import { GoalHud } from '../ui/goalHud';
import { Hud } from '../ui/hud';
import { PauseMenu } from '../ui/pauseMenu';
import { TouchControls } from '../ui/touchControls';

/*
 * Dev-only HUD lab (`pnpm dev`, then /christmas-project/hud-lab.html?data=worst). Feeds the real
 * Hud and GoalHud with fixture data at the simulation boundary; never part of the build.
 */

/** Plausible future curses (days 5–21) and goal texts, in the length range of the real ones. */
const FIXTURE_STRINGS: Record<string, string> = {
  'lab.goal.sleigh.title': 'Sugrąžink pavogtas Kalėdų Senelio roges',
  'lab.goal.sleigh.hint':
    'Grinčas paslėpė roges olos gilumoje. Surink visus aštuonis pakinktų varpelius ir nuvesk elnius iki rogių.',
  'lab.goal.sleigh.compact': 'Surink pakinktų varpelius ir nuvesk elnius.',
  'lab.toast.long':
    'Grinčas išjudino visus sniego senius – jie užstojo kelią į kalvą, apeik juos iš kairės!',
};

const FUTURE_CURSES: [string, string][] = [
  [
    'Nepaklusnūs sniego seniai',
    'Sniego seniai seka elfą ir užstoja kelią. Pastumti jie atšoka atgal į vietą po trijų sekundžių.',
  ],
  [
    'Šiaurės pašvaistės apakinimas',
    'Danguje sužibusi pašvaistė kas kelias sekundes nušviečia ekraną taip ryškiai, kad nieko nesimato.',
  ],
  [
    'Užšalę žibintai',
    'Uždegti žibintai po minutės vėl užšąla ir užgęsta, jei elfas nestovi šalia.',
  ],
  [
    'Pavogtos pirštinės',
    'Be pirštinių elfas negali ilgai nešti dovanų: po dešimties sekundžių dovana iškrenta.',
  ],
  [
    'Atbulinis vėjas',
    'Grinčo vėjas pučia priešinga kryptimi ir lėtai stumia elfą atgal nuo tikslo.',
  ],
  [
    'Pasislėpusios šukės',
    'Atsiradusi šukė po kelių sekundžių pasislepia po sniegu; ieškok jos pagal žybsnius.',
  ],
  ['Girgždantis ledas', 'Ant ledo elfas slysta toliau, o kas trečias žingsnis sukelia įtrūkimą.'],
  [
    'Užmigdyti elniai',
    'Elniai užmiega kas pusę minutės, o pažadinti juos galima tik varpų giesme.',
  ],
  ['Rūko kamuoliai', 'Iš olų išsiveržia tirštas rūkas, ir matomumas sumažėja iki trijų metrų.'],
  ['Susipainioję keliai', 'Grinčas sumaišė takų ženklus: kas antras takas veda atgal į aikštę.'],
  [
    'Sprogstantys sniego gniūžtės',
    'Iš kupolo krentančios gniūžtės sprogsta ir trumpam užpusto elfo kelią.',
  ],
  [
    'Dingęs šešėlis',
    'Elfas nebemato savo šešėlio, todėl sunku įvertinti, kur jis nusileis po šuolio.',
  ],
  ['Apsukta kamera', 'Kamera kas kelias sekundes pati pasisuka ketvirčiu rato.'],
  ['Įkyrus aidas', 'Kiekvienas garsas grįžta aidu po sekundės, ir varpų tvarką išgirsti sunku.'],
  ['Trumpėjanti diena', 'Kas minutę gaublyje vis tamsiau, kol neuždegi bent vieno žibinto.'],
  ['Grinčo kopijos', 'Aikštėje atsiranda netikri elfai, kurie paima dovanas pirma tavęs.'],
  [
    'Didžioji Grinčo išdaiga',
    'Visi atrakinti prakeiksmai suveikia kartu paskutinę gaublio minutę.',
  ],
];

for (const [i, [name, desc]] of FUTURE_CURSES.entries()) {
  FIXTURE_STRINGS[`lab.curse${String(i + 5)}.name`] = name;
  FIXTURE_STRINGS[`lab.curse${String(i + 5)}.description`] = desc;
}
Object.assign(lt as Record<string, string>, FIXTURE_STRINGS);

const key = (k: string): StringKey => k as StringKey;

function curse(day: number): RuleDef {
  const real = day <= 4;
  const base = real ? `rules.trukdis0${String(day)}` : `lab.curse${String(day)}`;
  return {
    id: `trukdis-${String(day).padStart(2, '0')}`,
    kind: 'disruption',
    day,
    name: key(`${base}.name`),
    description: key(`${base}.description`),
  } as RuleDef;
}

interface GoalFixture {
  id: string;
  kind: GoalDef['kind'];
  title: string;
  hint: string;
  compactHint?: string;
  status: GoalStatus;
  n: number;
  total: number;
}

interface Fixture {
  curses: number[];
  indicators: string[];
  goals: GoalFixture[];
  shards: { collected: number; total: number; waiting: boolean };
  meter: number;
  shaking: boolean;
  focusVerb: string | null;
  toasts: string[];
  card: number | null;
  bells: { order: number[]; step: number } | null;
}

const LIGHTS: GoalFixture = {
  id: 'lights',
  kind: 'light',
  title: 'goal.lights.title',
  hint: 'goal.lights.hint',
  status: 'active',
  n: 2,
  total: 5,
};
const PRESENTS: GoalFixture = {
  id: 'presents',
  kind: 'deliver',
  title: 'goal.presents.title',
  hint: 'goal.presents.hint',
  status: 'locked',
  n: 0,
  total: 3,
};
const BELLS: GoalFixture = {
  id: 'bells',
  kind: 'sequence',
  title: 'goal.bells.title',
  hint: 'goal.bells.hint',
  status: 'locked',
  n: 0,
  total: 3,
};

const reversed = (s: number): string => lt['hud.reversed'].replace('{s}', String(s));

const FIXTURES: Record<string, Fixture> = {
  demo: {
    curses: [1],
    indicators: ['hud.drift'],
    goals: [LIGHTS, PRESENTS, BELLS],
    shards: { collected: 0, total: 3, waiting: false },
    meter: 0.35,
    shaking: false,
    focusVerb: 'act.light',
    toasts: ['hud.lampLit'],
    card: null,
    bells: null,
  },
  // Globe 4 at its planned cap of 6 active curses, everything on screen at once.
  worst: {
    curses: [2, 3, 4, 12, 17, 21],
    indicators: ['hud.drift', 'hud.icicleHit', 'hud.smoke', 'reversed'],
    goals: [
      { ...LIGHTS, status: 'done', n: 12, total: 12 },
      { ...BELLS, status: 'active', n: 2, total: 3 },
      {
        id: 'sleigh',
        kind: 'deliver',
        title: 'lab.goal.sleigh.title',
        hint: 'lab.goal.sleigh.hint',
        compactHint: 'lab.goal.sleigh.compact',
        status: 'active',
        n: 7,
        total: 8,
      },
    ],
    shards: { collected: 11, total: 12, waiting: true },
    meter: 1,
    shaking: true,
    focusVerb: null,
    toasts: ['lab.toast.long', 'hud.letterBlown', 'letter.fragment'],
    card: 4,
    bells: { order: [2, 0, 1], step: 1 },
  },
  // Past the active-curse cap: only reachable if the cap is lifted, kept to test the list's scroll.
  all: {
    curses: Array.from({ length: 21 }, (_, i) => i + 1),
    indicators: ['hud.drift', 'hud.icicleHit', 'hud.smoke', 'reversed'],
    goals: [{ ...LIGHTS, status: 'solved', n: 5, total: 5 }, PRESENTS, BELLS],
    shards: { collected: 9, total: 12, waiting: false },
    meter: 0.8,
    shaking: false,
    focusVerb: 'act.deliver',
    toasts: [],
    card: 21,
    bells: null,
  },
  empty: {
    curses: [],
    indicators: [],
    goals: [LIGHTS, PRESENTS, BELLS].map((g) => ({ ...g, status: 'locked' as const })),
    shards: { collected: 0, total: 3, waiting: false },
    meter: 0,
    shaking: false,
    focusVerb: null,
    toasts: [],
    card: null,
    bells: null,
  },
  one: {
    curses: [1],
    indicators: ['reversed'],
    goals: [{ ...LIGHTS, n: 1, total: 1 }, PRESENTS, BELLS],
    shards: { collected: 1, total: 1, waiting: false },
    meter: 0.01,
    shaking: false,
    focusVerb: 'act.read',
    toasts: ['hud.bellRight'],
    card: 1,
    bells: null,
  },
};

const STATES: [string, string][] = [
  ['demo', 'Demo'],
  ['worst', 'Worst case'],
  ['all', '21 curses'],
  ['empty', 'Empty'],
  ['one', 'One'],
];

function fakeSim(f: Fixture, events: ReturnType<typeof mitt<Events>>): Simulation {
  const defs = f.curses.map(curse);
  const entries = f.goals.map(
    (g): GoalEntry =>
      ({
        def: {
          id: g.id,
          kind: g.kind,
          title: key(g.title),
          hint: key(g.hint),
          ...(g.compactHint ? { compactHint: key(g.compactHint) } : {}),
        },
        status: g.status,
        runtime: {
          progress: () => ({ n: g.n, total: g.total }),
          state:
            g.kind === 'sequence' && f.bells
              ? { kind: 'sequence', order: f.bells.order, step: f.bells.step }
              : { kind: g.kind },
        },
      }) as unknown as GoalEntry,
  );
  const shards = Array.from({ length: f.shards.total }, (_, i) => ({
    state:
      i < f.shards.collected
        ? 'collected'
        : i === f.shards.collected && f.shards.waiting
          ? 'waiting'
          : 'flying',
  }));
  return {
    events: {
      on: <K extends keyof Events>(type: K, fn: (e: Events[K]) => void) => {
        events.on(type, fn);
        return () => {
          events.off(type, fn);
        };
      },
    },
    rules: { all: () => defs },
    goals: {
      entries,
      shards,
      collected: () => f.shards.collected,
      total: () => f.shards.total,
      sequence: () => entries.find((e) => e.def.kind === 'sequence')?.runtime ?? null,
    },
    shake: { meter: () => f.meter, phase: f.shaking ? 'peak' : 'idle' },
    focus: f.focusVerb ? { id: 'lab', verb: key(f.focusVerb) } : null,
  } as unknown as Simulation;
}

function toastText(k: string): string {
  const params: Record<string, string> = { n: '2', total: '3' };
  return (
    (lt as Record<string, string>)[k]?.replace(/\{(\w+)\}/g, (_, p: string) => params[p] ?? p) ?? k
  );
}

const app = document.getElementById('app');
if (app) mount(app);

function mount(app: HTMLElement): void {
  app.style.background =
    'radial-gradient(circle at 50% 55%, #e8eef5 0 22%, #9fb3c8 22.2% 34%, #1b2440 34.2%)';
  const elf = document.createElement('div');
  elf.style.cssText =
    'position:absolute;left:50%;top:55%;width:1.6rem;height:2.4rem;margin:-1.2rem 0 0 -0.8rem;border-radius:40%;background:#c8323c';
  const layer = document.createElement('div');
  layer.style.cssText = 'position:absolute;inset:0';
  app.append(elf, layer);

  let stop = (): void => undefined;
  let toggleCurses = (): void => undefined;
  const show = (name: string): void => {
    stop();
    layer.replaceChildren();
    const f = FIXTURES[name] ?? FIXTURES['demo'];
    if (!f) return;
    const noop = (): void => undefined;
    const pause = new PauseMenu(layer, {
      onOpen: noop,
      onResume: noop,
      onReturnToTree: noop,
      onQuit: noop,
    });
    pause.setButtonVisible(true);
    const touch = new TouchControls(layer);
    touch.setPlaying(true);
    touch.setAction(f.focusVerb ? toastText(f.focusVerb) : null);
    const hud = new Hud(layer);
    toggleCurses = () => {
      hud.toggleCurses();
    };
    const goalHud = new GoalHud(layer);
    const events = mitt<Events>();
    const sim = fakeSim(f, events);
    hud.setCurses(sim.rules.all());
    goalHud.attach(sim);
    let countdown = 12;
    for (const id of f.indicators) {
      const ind: HudIndicator = {
        id,
        text: () => (id === 'reversed' ? reversed(countdown) : toastText(id)),
        visible: () => true,
      };
      hud.addIndicator(ind);
    }
    if (f.bells) events.emit('stone:read', { order: f.bells.order });
    const fire = (): void => {
      for (const k of f.toasts) goalHud.toast(toastText(k));
      if (f.card !== null) events.emit('shake:peak', { event: null, curse: curse(f.card).id });
    };
    fire();
    let since = 0;
    const loop = new FixedLoop(noop, (_alpha, frameDt) => {
      since += frameDt;
      if (since >= 1) {
        since = 0;
        countdown = countdown <= 1 ? 12 : countdown - 1;
      }
      hud.update();
      goalHud.update();
    });
    loop.start();
    const refire = window.setInterval(fire, 3600);
    stop = () => {
      loop.stop();
      window.clearInterval(refire);
    };
  };

  const params = new URLSearchParams(location.search);
  let current = params.get('data') ?? 'demo';
  const bar = document.createElement('div');
  bar.style.cssText =
    'position:fixed;left:50%;bottom:4px;transform:translateX(-50%);z-index:99;display:flex;gap:2px;padding:2px;border-radius:8px;background:#d4d4d8;font:12px system-ui,sans-serif';
  if (params.get('bar') === '0') bar.style.display = 'none';
  const buttons = STATES.map(([id, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'border:0;border-radius:6px;padding:4px 8px;font:inherit;cursor:pointer';
    b.addEventListener('click', () => {
      select(id);
    });
    bar.append(b);
    return [id, b] as const;
  });
  const select = (id: string): void => {
    current = id;
    params.set('data', id);
    history.replaceState(null, '', `?${params.toString()}`);
    for (const [bid, b] of buttons) b.style.background = bid === current ? '#fff' : 'transparent';
    show(id);
  };
  document.body.append(bar);
  // Tab folds the curse list, as in the game.
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      toggleCurses();
    }
  });
  select(current);
}
