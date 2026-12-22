import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

/** Top-level node names in public/models/kit.glb (its JSON chunk). */
function kitNodes(): string[] {
  const glb = readFileSync(new URL('../../public/models/kit.glb', import.meta.url));
  const length = glb.readUInt32LE(12);
  const json = JSON.parse(glb.subarray(20, 20 + length).toString('utf8')) as {
    nodes: { name?: string }[];
  };
  return json.nodes.map((n) => n.name ?? '');
}

it('the kit has the bridges globe models (art/blender/kit.py)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Bridge_Plank',
    'Bridge_Ice',
    'Bridge_Ice_Crack',
    'Bridge_Post',
    'Bridge_Broken',
    'Plank',
    'Beacon',
    'Beacon_Fire',
    'Cliff_Rock',
    'Ice_Spire',
    'Gate',
    'Gate_Door_L',
    'Gate_Door_R',
    'Gate_Lock',
    'Gate_Shackle',
    'Key_Part_1',
    'Key_Part_2',
    'Key_Part_3',
    'Road_Sign',
    'Road_Sign_Head',
    'Campfire',
    'Letter',
  ]) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has the ice spell models of trukdis #11 (art/blender/kit.py)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Ice_Fir_A',
    'Ice_Fir_B',
    'Ice_Fir_C',
    'Ice_Needle',
    'Ice_Grip',
    'Ice_Chip',
  ]) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has the cave globe models (art/blender/kit.py)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Old_Campfire',
    'Old_Campfire_Ember',
    'Ember_Pot',
    'Ember_Pot_Glow',
    'Big_Lantern',
    'Big_Lantern_Glass',
    'Big_Lantern_Flame',
    'Icicle_Curtain',
    'Cave_Arch',
    'Overhang_Lip',
    'Kucios_Table',
    'Grinch_Stool',
    'Kucios_Bowl',
    'Kucios_Candle',
    'Kucios_Candle_Flame',
    'Kucios_Hay',
    'Crooked_Spruce',
    'Straw_Ornament',
    'Snow_Slab',
  ]) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has the Ice Mountain models (art/blender/kit.py, mountain_props)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Summit_Crown',
    'Crag_A',
    'Crag_B',
    'Crag_C',
    'Wall_Torch',
    'Wall_Torch_Flame',
    'Ice_Crystals',
    'Stalagmite',
    'Grinch_Bed',
    'Grinch_Trunk',
  ]) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has the memory cutscene models (art/blender/kit.py, memory_props)', () => {
  const nodes = kitNodes();
  for (const name of ['Memory_Ledge', 'Grinch_Child', 'Child_Arm', 'Santa']) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has what the child writes his letter with (art/blender/kit.py, writing_props)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Writing_Stone',
    'Candle_Stub',
    'Candle_Stub_Flame',
    'Quill',
    'Child_Letter',
    'Letter_Line_1',
    'Letter_Line_4',
    'Letter_Seal',
  ]) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has Santa at his desk (art/blender/kit.py, desk_props)', () => {
  const nodes = kitNodes();
  for (const name of ['Santa_Arm', 'Desk_Drawer', 'Desk_Drawer_Back']) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has memory III’s study and letter (art/blender/kit.py, study_props)', () => {
  const nodes = kitNodes();
  for (const name of ['Past_Study', 'Past_Study_Flame', 'Letter_Corner']) {
    expect(nodes, name).toContain(name);
  }
});

it('the kit has the finale models, with every part the game moves (kit.py, finale_props)', () => {
  const nodes = kitNodes();
  for (const name of [
    'Grinch_Stand',
    'Grinch_Sit',
    'Grinch_Head',
    'Grinch_Gaze',
    'Grinch_Eyes',
    ...['Lid', 'Brow', 'Ear', 'Mouth'].flatMap((p) => [`Grinch_${p}_L`, `Grinch_${p}_R`]),
    'Grinch_Arm',
    'Grinch_Forearm',
    'Child_Stand',
    'Child_Lantern_Arm',
    'Santa_Face',
    'Santa_Rider',
    'Santa_Sleigh',
    'Sleigh_Deer',
    'Deer_Front',
    'Deer_Hind',
    'Table_Lantern',
    'Table_Lantern_Glass',
    'Table_Lantern_Flame',
    'Cave_Mouth',
    'Mountain_Terrace',
  ]) {
    expect(nodes, name).toContain(name);
  }
});
