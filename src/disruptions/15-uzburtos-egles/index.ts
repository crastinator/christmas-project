import type { StageMode } from '../../sim/stage';
import { wasPressed } from '../../input/actions';
import type { RuleDef } from '../../rules/rule';
import { atGlade, leftGlade, Spell, SPRUCES, START_REACH, TOUCH_REACH, type Phase } from './logic';
import { SYMBOLS } from './symbols';
import { setupGladeView } from './view';

/** Who may do what while the spell has the stage; in the other phases the globe is as usual. */
const STAGE: Partial<Record<Phase, StageMode>> = {
  intro: 'scene',
  enter: 'watch',
  show: 'watch',
  input: 'play',
  next: 'play',
  wrong: 'play',
  win: 'scene',
};

const uzburtosEgles: RuleDef = {
  id: 'trukdis-15',
  kind: 'disruption',
  day: 15,
  released: '2026-12-16',
  name: 'rules.trukdis15.name',
  description: 'rules.trukdis15.description',
  task: 'rules.trukdis15.task',
  activation: { globes: [1] },
  setup(ctx) {
    const glade = ctx.world.sites?.glade;
    if (!glade) return;
    const spell = new Spell(ctx.rng.fork('spell'));
    for (const tree of glade.trees) ctx.addObstacle(tree);
    const shut = glade.barrier.map((o) => ctx.addObstacle(o));

    /** Gives the stage what the spell's phase needs, and gives it up when it needs none. */
    const setStage = (): void => {
      const mode = STAGE[spell.phase];
      if (mode) ctx.stage.take(mode);
      else ctx.stage.leave();
    };

    /** „Nuimti kerus“ was pressed while the stage could not be had (a shake): begin when it can. */
    let wanted = false;
    const begin = (): void => {
      wanted = !ctx.stage.take('watch');
      if (!wanted) spell.begin();
    };

    let lit = -1;
    ctx.onTick(() => {
      if (spell.phase === 'hidden') {
        if (!atGlade(glade, ctx.player) || !ctx.stage.take('scene')) return;
        spell.discover();
        ctx.events.emit('glade:found', {});
      } else {
        const input = ctx.input.current;
        if (wasPressed(input, 'cancel')) {
          spell.skip();
          spell.leave();
        }
        if (wasPressed(input, 'replay')) spell.replay();
        if (leftGlade(glade, ctx.player)) spell.leave();
        spell.step();
        const { x, z } = ctx.player;
        const near = Math.hypot(x - glade.centre.x, z - glade.centre.z) <= START_REACH;
        if (wanted && spell.phase === 'ready' && near) begin();
        else wanted = false;
      }
      if (spell.lit !== lit) {
        lit = spell.lit;
        if (lit >= 0) ctx.events.emit('glade:lit', { tree: lit });
      }
      setStage();
    }, 'post');
    // Put back at the tree, or the globe done: whatever was going on in the glade is over.
    const stop = (): void => {
      wanted = false;
      spell.skip();
      spell.leave();
      setStage();
    };
    ctx.events.on('player:respawn', stop);
    ctx.events.on('globe:complete', stop);

    ctx.interact({
      id: 'begin',
      x: glade.centre.x,
      z: glade.centre.z,
      radius: START_REACH,
      verb: 'act.breakSpell',
      enabled: () => spell.phase === 'ready',
      act: begin,
    });
    for (let i = 0; i < SPRUCES; i++) {
      const tree = glade.trees[i];
      if (!tree) continue;
      ctx.interact({
        id: `tree:${i}`,
        x: tree.x,
        z: tree.z,
        radius: TOUCH_REACH,
        verb: 'act.touch',
        icon: SYMBOLS[i]?.glyph ?? '',
        marker: false,
        // Still marked during the short lock after a touch; the touch itself is what is refused.
        enabled: () => spell.phase === 'input',
        act: () => {
          const result = spell.touch(i);
          if (!result) return;
          ctx.events.emit('glade:touched', { tree: i, right: result !== 'wrong' });
          if (result === 'round') ctx.events.emit('glade:round', { n: spell.round });
          if (result === 'open') {
            for (const open of shut) open();
            ctx.events.emit('glade:open', {});
          }
          setStage();
        },
      });
    }
    if (ctx.view) setupGladeView(ctx, glade, spell);
  },
};

export default uzburtosEgles;
