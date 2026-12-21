"""Globe kit: the pedestal and every prop of the first globe, low-poly and flat-shaded.

Run headless (then compress with scripts/optimize-models.ts):
    blender -b --factory-startup --python art/blender/kit.py -- --export /tmp/kit.glb

Every asset is a top-level object at the origin, standing on z = 0 with its front towards -y
(+z in three.js). Named children the game relies on (src/render/kit.ts):
  Pedestal / Pedestal_Plate (front quad, UV 0..1, the globe name is painted on it)
  Fir_A, Fir_B, Fir_C, Tree_Big (+ Tree_Lights, Tree_Star)
  Ice_Fir_A/B/C (the same spruces turned to ice), Ice_Needle (tip towards +x, middle at the
  origin), Ice_Chip (a splinter) and Ice_Grip (the ice that holds the elf's legs); trukdis #11
  House_A/B/C (+ House_*_Windows: emissive, Wreath_Bow: tinted per goal)
  Lamp (+ Lamp_Glass), Fence, Present (+ Present_Ribbon), Shard, Bell, Bell_Post,
  Sign_Stone (+ Sign_Face: UV quad with the bell order), Reindeer (+ Reindeer_Head),
  Rock_A, Rock_B, Stump, Logs, Snowman, Sled, Hay, Drift, Icicles,
  Grinch_Hand (+ Finger_1..4, Thumb: origins at the knuckles, so the game can curl them)
Globe 2, the frozen lakes:
  Ice_Block (+ Ice_Crack_1, Ice_Crack_2: shown after weak hits; the present inside is the game's)
  Shelter (lean-to, open side to -y), Campfire (+ Campfire_Flame), Reeds, Boat, Letter
Globe 3, the crumbling ice bridges (a bridge tile runs along y, its deck top at z = 0):
  Bridge_Plank (rope bridge tile), Bridge_Ice (fragile ice tile), Bridge_Ice_Crack (cracks laid
  over a cracked tile), Bridge_Post (rope post at a bridge's end), Bridge_Broken (torn end hanging
  into the abyss, the gap towards -y), Plank (the wooden plank the elf carries), Beacon
  (+ Beacon_Fire: hidden until lit), Cliff_Rock, Ice_Spire, Gate (+ Gate_Door_L / Gate_Door_R:
  origins at their hinges, Gate_Lock, Gate_Shackle) and Key_Part_1..3 (trukdis #5),
  Road_Sign (+ Road_Sign_Head: the arrow board, turning about the post; trukdis #4)
Globe 4, the Grinch's cave on the Ice Mountain:
  Old_Campfire (+ Old_Campfire_Ember), Ember_Pot (+ Ember_Pot_Glow: the carried ember),
  Big_Lantern (+ Big_Lantern_Glass: dark until lit, Big_Lantern_Flame: hidden until lit),
  Icicle_Curtain (closes the mouth, 1 m wide), Cave_Arch (the mouth's rock frame), Overhang_Lip
  (a rock lip jutting towards -y from its origin at the top back edge), Kucios_Table,
  Grinch_Stool, Kucios_Bowl, Kucios_Candle (+ Kucios_Candle_Flame), Kucios_Hay, Crooked_Spruce,
  Straw_Ornament, Snow_Slab
  The Ice Mountain: Summit_Crown (spires over the summit), Crag_A/B/C (boulders), Wall_Torch
  (+ Wall_Torch_Flame: hidden until lit; the origin on the rock, the arm towards -y),
  Ice_Crystals (glowing), Stalagmite, Grinch_Bed, Grinch_Trunk (full of unanswered letters)
The memory cutscenes:
  Memory_Ledge, Grinch_Child (+ Child_Arm: points up from the shoulder), Santa
  Santa_Arm (points up from its origin at the shoulder, thumb towards -x),
  Desk_Drawer (+ Desk_Drawer_Back: stays in the desk while the drawer slides out),
  Writing_Stone, Candle_Stub (+ Candle_Stub_Flame), Quill (origin at its nib),
  Child_Letter (+ Letter_Line_1..4: they grow from their left end as he writes, Letter_Seal),
  Past_Study (+ Past_Study_Flame): Santa's study fifty years ago, in the room's own coordinates,
  Letter_Corner (what sticks out of the shut drawer; its origin on the drawer's top edge)
The finale:
  Grinch_Stand and Grinch_Sit (bodies), Grinch_Head (+ Grinch_Gaze, Grinch_Eyes: they glow,
  Grinch_Lid_L/R, Grinch_Brow_L/R, Grinch_Ear_L/R, Grinch_Mouth_L/R), Grinch_Arm and
  Grinch_Forearm (each points up from its joint), Child_Stand and Child_Lantern_Arm (points up),
  Santa_Face (eyes and cheeks laid over Santa), Santa_Rider (Santa from the chest up),
  Santa_Sleigh, Sleigh_Deer (+ Deer_Front, Deer_Hind: its legs), Table_Lantern
  (+ Table_Lantern_Glass, Table_Lantern_Flame; held by its ring, 0.335 up),
  Cave_Mouth (opening 1.7 x 2.4 m towards -y), Mountain_Terrace
Trukdis #15, the enchanted spruces:
  Charm_Fir_Heart / _Star / _Snowflake / _Moon (+ *_Bulbs: the garland's glass, *_Top: the symbol
  on the tip, *_Rim: its dark edge), Charm_Gate (half of the barrier, from its middle out to +x;
  + Charm_Gate_Magic: the glowing threads), Charm_Lock (+ Charm_Lock_Crystal_1..3)
"""

import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lowpoly as lp  # noqa: E402

TOP = []


def asset(ob):
    TOP.append(ob)
    return ob


def quad_uv(name, material, w, h, loc, rot=(0, 0, 0)):
    """A single quad facing -y with UVs 0..1, for faces the game paints on (plate, sign)."""
    me = bpy.data.meshes.new(name)
    verts = [(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)]
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for loop, co in zip(me.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[loop.index].uv = co
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(lp.mat(material))
    ob.location = loc
    ob.rotation_euler = rot
    return ob


def apply_all(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def apply_transform(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)


# --------------------------------------------------------------------------- pedestal


def pedestal():
    wood = lp.lathe("Pedestal", "woodDark", [
        (1.10, 0.0), (1.13, 0.03), (1.13, 0.09), (1.05, 0.11), (1.0, 0.15), (0.94, 0.22),
        (0.91, 0.30), (0.91, 0.42), (0.95, 0.47), (0.97, 0.51), (0.92, 0.55), (0.88, 0.58),
    ], sides=36)
    band = lp.lathe("Pedestal_Band", "brass", [
        (1.06, 0.105), (1.075, 0.125), (1.06, 0.145), (1.0, 0.15),
    ], sides=36, cap=False)
    collar = lp.lathe("Pedestal_Collar", "brass", [
        (0.89, 0.575), (0.915, 0.6), (0.9, 0.64), (0.86, 0.66), (0.83, 0.66),
    ], sides=36)
    body = lp.join("Pedestal", [wood, band, collar])
    frame = lp.box("Pedestal_PlateFrame", "brass", (0.66, 0.03, 0.2), loc=(0, -0.915, 0.255),
                   rot=(math.radians(-6), 0, 0))
    lp.parent(frame, body)
    # quad_uv is already upright: tilt it with the frame's front (-6°), just in front of it.
    plate = quad_uv("Pedestal_Plate", "brass", 0.6, 0.15, (0, -0.935, 0.355),
                    (math.radians(-6), 0, 0))
    lp.parent(plate, body)
    return asset(body)


# --------------------------------------------------------------------------- trees


def fir(name, tiers, trunk_h, color, rng, snow=True):
    parts = [lp.cone(f"{name}_trunk", "woodDark", 0.13, 0.1, trunk_h + 0.2, sides=6)]
    for k, (r, h, z) in enumerate(tiers):
        rot = (0, 0, rng.uniform(0, math.tau))
        parts.append(lp.cone(f"{name}_t{k}", color, r, 0.04, h, sides=7, loc=(0, 0, z), rot=rot,
                             rng=rng, jit=r * 0.06))
        if snow:
            # A snowy cap over the upper part of each tier.
            sh = h * 0.5
            parts.append(lp.cone(f"{name}_s{k}", "snow", r * 0.56, 0.03, sh, sides=7,
                                 loc=(0, 0, z + h - sh + 0.02), rot=rot))
    return lp.join(name, parts)


FIR_TIERS = {
    "A": [(0.95, 1.2, 0.3), (0.72, 1.0, 0.95), (0.48, 0.85, 1.55)],
    "B": [(1.2, 1.3, 0.3), (0.98, 1.15, 0.95), (0.74, 1.0, 1.6), (0.45, 0.8, 2.2)],
    "C": [(0.7, 0.9, 0.2), (0.48, 0.75, 0.65)],
}


def trees():
    rng = lp.rng_for("firs")
    asset(fir("Fir_A", FIR_TIERS["A"], 0.3, "pine", rng))
    asset(fir("Fir_B", FIR_TIERS["B"], 0.3, "pineDark", rng))
    asset(fir("Fir_C", FIR_TIERS["C"], 0.2, "pineLight", rng))
    big = fir("Tree_Big", [(1.55, 1.5, 0.4), (1.28, 1.3, 1.15), (1.0, 1.15, 1.9), (0.7, 1.0, 2.6),
                           (0.42, 0.8, 3.25)], 0.4, "pine", rng, snow=False)
    deco = []
    lights = []
    for k in range(34):
        t = k / 34
        z = 0.65 + t * 3.0
        r = 1.45 * (1 - t) + 0.12
        a = k * 2.399
        p = (math.cos(a) * r * 0.86, math.sin(a) * r * 0.86, z)
        if k % 3 == 0:
            deco.append(lp.uvsphere(f"b{k}", "berry" if k % 2 else "gold", 0.1, 6, 4, loc=p))
        elif k % 3 == 1:
            # Šiaudinukas: a small straw diamond.
            deco.append(lp.ico(f"s{k}", "straw", 0.09, 0, loc=p, scale=(0.8, 0.8, 1.4)))
        lights.append(lp.uvsphere(f"l{k}", "warm_glow", 0.05, 5, 3,
                                  loc=(p[0] * 1.04, p[1] * 1.04, p[2] + 0.15)))
    big = lp.join("Tree_Big", [big] + deco)
    light_ob = lp.join("Tree_Lights", lights)
    lp.parent(light_ob, big)
    star_pts = []
    for i in range(10):
        a = math.pi / 2 + i * math.pi / 5
        rr = 0.32 if i % 2 == 0 else 0.14
        star_pts.append((math.cos(a) * rr, math.sin(a) * rr))
    star = lp.prism("Tree_Star", "gold_glow", star_pts, 0.09, loc=(0, 0, 4.3))
    lp.parent(star, big)
    asset(big)


def faceted(name, verts, faces):
    """A mesh from (corner indices, material) faces, turned outwards."""
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], [f for f, _ in faces])
    names = sorted({m for _, m in faces})
    for m in names:
        me.materials.append(lp.mat(m))
    for poly, (_, m) in zip(me.polygons, faces):
        poly.material_index = names.index(m)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ice_tier(name, r, h, z, rng, boughs=7):
    """One tier of a frozen spruce: sharp boughs, each a ridge with a lit and a deep facet, frost
    on the upper part and along the ridge; icicles hang from the tips."""
    n = boughs * 2
    turn = rng.uniform(0, math.tau)
    rings = [[], [], []]
    tips = []
    for i in range(n):
        a = turn + i / n * math.tau
        bough = i % 2 == 0
        reach = r * (rng.uniform(1.0, 1.14) if bough else 0.7)
        drop = rng.uniform(-0.12, -0.05) if bough else 0.1
        for ring, (d, y) in zip(rings, ((r * (0.3 if bough else 0.2), h * 0.66),
                                        (r * (0.68 if bough else 0.44), h * 0.34),
                                        (reach, drop))):
            ring.append((math.cos(a) * d, math.sin(a) * d, z + y))
        if bough:
            tips.append(rings[2][-1])
    verts = [(0, 0, z + h), (0, 0, z + 0.2)] + [v for ring in rings for v in ring]
    faces = []
    for i in range(n):
        j = (i + 1) % n
        lit = i % 2 == 0
        up, mid, rim = (2 + k * n for k in range(3))
        faces.append(((0, up + i, up + j), "snow"))
        faces.append(((up + i, mid + i, mid + j, up + j), "snow" if lit else "ice"))
        faces.append(((mid + i, rim + i, rim + j, mid + j), "iceSpell" if lit else "iceSpellDeep"))
        faces.append(((1, rim + j, rim + i), "iceSpellDeep"))
    parts = [faceted(name, verts, faces)]
    for k, (x, y, tz) in enumerate(tips):
        ln = rng.uniform(0.24, 0.5) * (0.7 + 0.3 * r)
        parts.append(lp.cone(f"{name}_i{k}", "ice" if k % 2 else "snow", 0.0, 0.065, ln, sides=5,
                             loc=(x * 0.9, y * 0.9, tz + 0.015 - ln)))
    return parts


def ice_crystal(name, material, r, h, loc, rot):
    """A hexagonal crystal with a bevelled point."""
    return lp.lathe(name, material, [(r * 0.8, 0), (r, h * 0.45), (0, h)], sides=5, loc=loc,
                    rot=rot)


def ice_spell_props():
    """Trukdis #11: the enchanted spruces as ice, and what they shoot."""
    rng = lp.rng_for("ice_spell")
    for kind, tiers in FIR_TIERS.items():
        name = f"Ice_Fir_{kind}"
        parts = [lp.cone(f"{name}_trunk", "iceSpellDeep", 0.17, 0.12, 0.5, sides=6)]
        for k, (r, h, z) in enumerate(tiers):
            parts += ice_tier(f"{name}_t{k}", r, h, z, rng)
        top_r, top_h, top_z = tiers[-1]
        parts.append(ice_crystal(f"{name}_top", "iceSpell", 0.07, 0.42,
                                 (0, 0, top_z + top_h - 0.16), (0, 0, 0)))
        # Ice bursting out of the snow round the foot.
        foot = tiers[0][0]
        for k in range(9):
            a = k / 9 * math.tau + rng.uniform(-0.25, 0.25)
            d = foot * rng.uniform(0.72, 0.98)
            lean = rng.uniform(0.2, 0.5)
            parts.append(ice_crystal(f"{name}_c{k}", ("ice", "iceSpell", "iceSpellDeep")[k % 3],
                                     rng.uniform(0.06, 0.1), rng.uniform(0.4, 0.8),
                                     (math.cos(a) * d, math.sin(a) * d, -0.05), (0, lean, a)))
        asset(lp.join(name, parts))
    asset(lp.join("Ice_Needle", [
        lp.lathe("IN_core", "iceSpell", [(0, -0.38), (0.075, -0.2), (0.055, 0.05), (0, 0.42)],
                 sides=4, rot=(0, math.pi / 2, 0)),
        lp.lathe("IN_frost", "snow", [(0, -0.44), (0.05, -0.3), (0.085, -0.17), (0, -0.1)],
                 sides=4, rot=(0, math.pi / 2, 0)),
    ]))
    # Crystals closing round the elf, waist-high: his face and hat stay in view.
    grip = []
    for k in range(9):
        a = k / 9 * math.tau + rng.uniform(-0.12, 0.12)
        grip.append(ice_crystal(f"IG_{k}", ("iceSpell", "snow", "iceSpellDeep")[k % 3],
                                rng.uniform(0.1, 0.14), rng.uniform(0.42, 0.78),
                                (math.cos(a) * 0.27, math.sin(a) * 0.27, -0.04),
                                (0, rng.uniform(0.05, 0.3), a)))
    asset(lp.join("Ice_Grip", grip))
    asset(lp.ico("Ice_Chip", "ice", 0.09, 0, scale=(0.5, 0.8, 1.3), rng=rng, jit=0.02))


# --------------------------------------------------------------------------- houses


def gable_roof(name, w, d, wall_h, roof_h, over, material, rng):
    """Two roof slabs from the ridge down past the eaves, a snow layer on each, ridge along x."""
    ridge = Vector((0, 0, wall_h + roof_h))
    parts = []
    for s in (-1, 1):
        # Slope line from the ridge through the wall top, extended by the overhang.
        eave_wall = Vector((0, s * d / 2, wall_h))
        dirv = (eave_wall - ridge).normalized()
        eave = eave_wall + dirv * over
        length = (eave - ridge).length + 0.06
        mid = (ridge + eave) / 2
        angle = math.atan2(dirv.z, abs(dirv.y)) * s
        slab = lp.box(f"{name}_slab{s}", material, (w + over * 2, length, 0.12),
                      loc=(0, 0, -0.06))
        slab.rotation_euler = (angle, 0, 0)
        slab.location = mid
        snow = lp.box(f"{name}_snow{s}", "snow", (w + over * 2 - 0.12, length * 0.9, 0.1),
                      loc=(0, 0, 0.04))
        snow.rotation_euler = (angle, 0, 0)
        snow.location = mid + Vector((0, -s * 0.02, 0))
        apply_all(slab)
        apply_all(snow)
        parts += [slab, snow]
    return parts


def house(name, w, d, wall_h, roof_h, wall_mat, roof_mat, trim_mat, rng, round_window=False):
    parts = [
        lp.box(f"{name}_found", "stone", (w + 0.12, d + 0.12, 0.18)),
        lp.box(f"{name}_walls", wall_mat, (w, d, wall_h)),
    ]
    gable = lp.prism(f"{name}_gable", wall_mat,
                     [(-d / 2, wall_h), (d / 2, wall_h), (0, wall_h + roof_h)], w,
                     rot=(0, 0, math.pi / 2))
    parts.append(gable)
    parts += gable_roof(name, w, d, wall_h, roof_h, 0.22, roof_mat, rng)
    if wall_mat == "wood":
        for k in range(4):
            z = 0.35 + k * (wall_h - 0.4) / 3
            parts.append(lp.box(f"{name}_log{k}", "woodDark", (w + 0.04, d + 0.04, 0.05),
                                loc=(0, 0, z)))
    if wall_mat == "plaster":
        # 1 cm proud of the side walls: a beam in the wall's plane z-fights with it.
        for x in (-w / 2 + 0.04, w / 2 - 0.04):
            parts.append(lp.box(f"{name}_beam{x}", trim_mat, (0.1, d + 0.03, wall_h),
                                loc=(x, 0, 0)))
        parts.append(lp.box(f"{name}_beamH", trim_mat, (w + 0.03, d + 0.03, 0.1),
                            loc=(0, 0, wall_h - 0.1)))
    chim = lp.box(f"{name}_chim", "stone", (0.3, 0.3, roof_h + 0.6), loc=(w * 0.25, d * 0.18,
                                                                           wall_h))
    chim_snow = lp.box(f"{name}_chimsnow", "snow", (0.36, 0.36, 0.08),
                       loc=(w * 0.25, d * 0.18, wall_h + roof_h + 0.6))
    door = lp.box(f"{name}_door", "woodDark", (0.48, 0.08, 0.86), loc=(0, -d / 2 - 0.02, 0.18))
    door_frame = lp.box(f"{name}_doorframe", trim_mat, (0.6, 0.06, 0.96),
                        loc=(0, -d / 2 - 0.005, 0.16))
    step = lp.box(f"{name}_step", "stone", (0.8, 0.35, 0.1), loc=(0, -d / 2 - 0.15, 0))
    parts += [chim, chim_snow, door_frame, door, step]
    # Icicles along the front eave.
    for k in range(7):
        x = -w / 2 + 0.15 + k * (w - 0.3) / 6
        ln = rng.uniform(0.12, 0.3)
        parts.append(lp.cone(f"{name}_ic{k}", "ice", 0.035, 0.0, ln, sides=4,
                             loc=(x, -d / 2 - 0.2, wall_h - ln + 0.05), rot=(math.pi, 0, 0)))
    body = lp.join(name, parts)

    wins = []
    frames = []
    for x in (-w * 0.3, w * 0.3):
        wins.append(lp.box(f"{name}_w{x}", "warm_glow", (0.36, 0.06, 0.42),
                           loc=(x, -d / 2 - 0.01, wall_h * 0.42)))
        frames.append(lp.box(f"{name}_wf{x}", trim_mat, (0.46, 0.05, 0.06),
                             loc=(x, -d / 2 - 0.03, wall_h * 0.42 + 0.18)))
        # Shorter than the window, so its ends are not in the window's top and bottom planes.
        frames.append(lp.box(f"{name}_wfv{x}", trim_mat, (0.05, 0.05, 0.4),
                             loc=(x, -d / 2 - 0.04, wall_h * 0.42 + 0.01)))
        frames.append(lp.box(f"{name}_wfs{x}", "snow", (0.5, 0.12, 0.05),
                             loc=(x, -d / 2 - 0.05, wall_h * 0.42 - 0.03)))
    for y in (-d * 0.2, d * 0.2):
        wins.append(lp.box(f"{name}_ws{y}", "warm_glow", (0.06, 0.32, 0.38),
                           loc=(w / 2 + 0.01, y, wall_h * 0.42)))
    if round_window:
        win = lp.cone(f"{name}_wr", "warm_glow", 0.17, 0.17, 0.06, sides=8,
                      loc=(w / 2 - 0.02, 0, wall_h + roof_h * 0.38), rot=(0, math.pi / 2, 0))
        wins.append(win)
    windows = lp.join(f"{name}_Windows", wins)
    lp.parent(windows, body)
    trim = lp.join(f"{name}_Trim", frames)
    body = lp.join(name, [body, trim])
    lp.parent(windows, body)

    wreath = lp.torus(f"{name}_Wreath", "pine", 0.15, 0.055, 10, 4, loc=(0, -d / 2 - 0.09, 0.82),
                      rot=(math.pi / 2, 0, 0))
    lp.parent(wreath, body)
    bow = lp.join(f"{name}_Bow", [
        lp.ico(f"{name}_bowA", "berry", 0.07, 0, loc=(-0.06, -d / 2 - 0.13, 0.7),
               scale=(1.2, 0.5, 0.8)),
        lp.ico(f"{name}_bowB", "berry", 0.07, 0, loc=(0.06, -d / 2 - 0.13, 0.7),
               scale=(1.2, 0.5, 0.8)),
        lp.box(f"{name}_bowC", "berry", (0.05, 0.05, 0.2), loc=(0, -d / 2 - 0.12, 0.5)),
    ])
    bow.name = f"{name}_Wreath_Bow"
    lp.parent(bow, body)
    return asset(body)


def houses():
    rng = lp.rng_for("houses")
    house("House_A", 2.0, 1.8, 1.25, 0.95, "wood", "berry", "woodLight", rng)
    house("House_B", 2.1, 1.7, 1.3, 0.9, "plaster", "roofBlue", "woodDark", rng)
    house("House_C", 1.6, 1.6, 1.7, 1.2, "woodLight", "roofGreen", "woodDark", rng,
          round_window=True)


# --------------------------------------------------------------------------- village props


def lamp():
    rng = lp.rng_for("lamp")
    parts = [
        lp.cone("Lamp_base", "iron", 0.16, 0.1, 0.18, sides=8),
        lp.cone("Lamp_post", "iron", 0.05, 0.04, 1.7, sides=6, loc=(0, 0, 0.18)),
        lp.box("Lamp_bottom", "iron", (0.3, 0.3, 0.05), loc=(0, 0, 1.86)),
        lp.cone("Lamp_cap", "iron", 0.24, 0.02, 0.22, sides=4, loc=(0, 0, 2.18),
                rot=(0, 0, math.pi / 4)),
        lp.cone("Lamp_snow", "snow", 0.17, 0.02, 0.1, sides=4, loc=(0, 0, 2.28),
                rot=(0, 0, math.pi / 4)),
    ]
    for x, y in ((-0.12, -0.12), (0.12, -0.12), (0.12, 0.12), (-0.12, 0.12)):
        parts.append(lp.box(f"Lamp_bar{x}{y}", "iron", (0.03, 0.03, 0.3), loc=(x, y, 1.9)))
    body = lp.join("Lamp", parts)
    glass = lp.box("Lamp_Glass", "warm_glow", (0.2, 0.2, 0.28), loc=(0, 0, 1.91))
    lp.parent(glass, body)
    del rng
    return asset(body)


def fence():
    parts = []
    for x in (-0.5, 0.5):
        parts.append(lp.box(f"F_post{x}", "woodDark", (0.09, 0.09, 0.72), loc=(x, 0, 0)))
        parts.append(lp.box(f"F_postsnow{x}", "snow", (0.12, 0.12, 0.06), loc=(x, 0, 0.72)))
    for z in (0.28, 0.54):
        parts.append(lp.box(f"F_rail{z}", "wood", (1.08, 0.05, 0.09), loc=(0, 0, z)))
    parts.append(lp.box("F_railsnow", "snow", (1.0, 0.08, 0.04), loc=(0, 0, 0.63)))
    return asset(lp.join("Fence", parts))


def present():
    wrap = lp.box("Present", "berry", (0.44, 0.44, 0.4))
    lid = lp.box("Present_lid", "berry", (0.48, 0.48, 0.08), loc=(0, 0, 0.38))
    wrap = lp.join("Present", [wrap, lid])
    ribbon = lp.join("Present_Ribbon", [
        lp.box("R1", "gold", (0.08, 0.5, 0.48)),
        lp.box("R2", "gold", (0.5, 0.08, 0.48)),
        lp.torus("Bow1", "gold", 0.07, 0.025, 8, 4, loc=(-0.07, 0, 0.52), rot=(0, 1.1, 0)),
        lp.torus("Bow2", "gold", 0.07, 0.025, 8, 4, loc=(0.07, 0, 0.52), rot=(0, -1.1, 0)),
    ])
    lp.parent(ribbon, wrap)
    return asset(wrap)


def shard():
    bm = bmesh.new()
    rng = lp.rng_for("shard")
    top = bm.verts.new((0.02, 0.0, 0.62))
    bottom = bm.verts.new((-0.02, 0.01, -0.26))
    ring = []
    for i in range(5):
        a = i / 5 * math.tau + rng.uniform(-0.2, 0.2)
        r = rng.uniform(0.12, 0.19)
        ring.append(bm.verts.new((math.cos(a) * r, math.sin(a) * r, rng.uniform(0.05, 0.2))))
    for i in range(5):
        j = (i + 1) % 5
        bm.faces.new((ring[i], ring[j], top))
        bm.faces.new((ring[j], ring[i], bottom))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return asset(lp.new_object("Shard", bm, "shard_glow"))


def bell():
    profile = [(0.29, 0.0), (0.31, 0.03), (0.26, 0.08), (0.21, 0.19), (0.18, 0.31), (0.16, 0.39),
               (0.11, 0.45), (0.0, 0.47)]
    b = lp.lathe("Bell", "bronze", [(r, z - 0.5) for r, z in profile], sides=10)
    loop = lp.torus("Bell_loop", "iron", 0.05, 0.015, 8, 4, loc=(0, 0, -0.0),
                    rot=(math.pi / 2, 0, 0))
    clapper = lp.uvsphere("Bell_clapper", "iron", 0.06, 6, 4, loc=(0, 0, -0.48))
    return asset(lp.join("Bell", [b, loop, clapper]))


def bell_post():
    parts = [
        lp.box("BP_post", "woodDark", (0.14, 0.14, 1.75)),
        lp.box("BP_arm", "woodDark", (0.1, 0.62, 0.1), loc=(0, -0.26, 1.6)),
        lp.box("BP_brace", "woodDark", (0.07, 0.07, 0.42), loc=(0, -0.14, 1.32),
               rot=(math.radians(-40), 0, 0)),
        # Ends inside the post: flush with its back, the two faces would z-fight.
        lp.box("BP_snow", "snow", (0.16, 0.64, 0.06), loc=(0, -0.27, 1.7)),
        lp.box("BP_cap", "snow", (0.18, 0.18, 0.06), loc=(0, 0, 1.75)),
        lp.cone("BP_mound", "snow", 0.32, 0.1, 0.14, sides=7),
    ]
    return asset(lp.join("Bell_Post", parts))


def sign_stone():
    rng = lp.rng_for("sign")
    pts = [(-0.55, 0.0), (0.55, 0.0), (0.58, 0.8), (0.42, 1.05), (0.0, 1.15), (-0.42, 1.05),
           (-0.58, 0.8)]
    slab = lp.prism("Sign_Stone", "stoneLight", pts, 0.24)
    snow = lp.ico("Sign_snow", "snow", 0.42, 1, loc=(0, 0, 1.08), scale=(1.3, 0.45, 0.3),
                  rng=rng, jit=0.03)
    base = lp.ico("Sign_base", "stone", 0.5, 1, loc=(0, 0, 0.0), scale=(1.4, 0.8, 0.35),
                  rng=rng, jit=0.05)
    body = lp.join("Sign_Stone", [slab, snow, base])
    # Upright, just in front of the slab: the bell order painted on it stays in view.
    face = quad_uv("Sign_Face", "stoneLight", 0.92, 0.72, (0, -0.125, 0.55))
    lp.parent(face, body)
    return asset(body)


def reindeer():
    rng = lp.rng_for("reindeer")
    parts = [
        lp.ico("RD_body", "reindeer", 0.5, 1, loc=(0, 0, 0.82), scale=(0.62, 1.15, 0.6), rng=rng,
               jit=0.03),
        lp.ico("RD_belly", "reindeerLight", 0.4, 1, loc=(0, 0.02, 0.7), scale=(0.6, 1.1, 0.45)),
        lp.cone("RD_tail", "reindeerLight", 0.08, 0.02, 0.16, sides=5, loc=(0, 0.5, 0.92),
                rot=(math.radians(-60), 0, 0)),
    ]
    for x in (-0.18, 0.18):
        for y in (-0.36, 0.36):
            parts.append(lp.box(f"RD_leg{x}{y}", "reindeer", (0.11, 0.11, 0.62),
                                loc=(x, y, 0.06)))
            parts.append(lp.box(f"RD_hoof{x}{y}", "coal", (0.13, 0.13, 0.08), loc=(x, y, 0)))
    body = lp.join("Reindeer", parts)
    # Built around the hinge (the head's origin), which sits inside the body's front: the neck
    # starts in the body and ends inside the head, so no gap opens when the head nods.
    lean = math.radians(32)
    neck_len = 0.46
    top = (0, -neck_len * math.sin(lean), neck_len * math.cos(lean))
    head_parts = [
        lp.cone("RD_neck", "reindeer", 0.21, 0.15, neck_len + 0.08, sides=7, loc=(0, 0.04, -0.06),
                rot=(lean, 0, 0)),
        lp.ico("RD_neckJoin", "reindeer", 0.16, 1, loc=(0, top[1], top[2])),
        lp.ico("RD_head", "reindeer", 0.2, 1, loc=(0, top[1] - 0.12, top[2] + 0.06),
               scale=(0.78, 1.3, 0.82)),
        lp.ico("RD_muzzle", "reindeerLight", 0.13, 1, loc=(0, top[1] - 0.33, top[2] - 0.0),
               scale=(0.8, 1.0, 0.72)),
        lp.uvsphere("RD_nose", "berry", 0.06, 6, 4, loc=(0, top[1] - 0.45, top[2] + 0.03)),
    ]
    hx, hy, hz = 0, top[1] - 0.08, top[2] + 0.12
    for s in (-1, 1):
        head_parts.append(lp.cone(f"RD_ear{s}", "reindeer", 0.06, 0.01, 0.18, sides=4,
                                  loc=(s * 0.13, hy + 0.06, hz + 0.02), rot=(0, s * 1.2, 0)))
        head_parts.append(lp.uvsphere(f"RD_eye{s}", "coal", 0.026, 5, 3,
                                      loc=(s * 0.11, hy - 0.16, hz + 0.0)))
        base = (s * 0.08, hy + 0.03, hz + 0.06)
        head_parts.append(lp.box(f"RD_ant{s}", "antler", (0.04, 0.04, 0.42), loc=base,
                                 rot=(0.2, s * 0.45, 0)))
        head_parts.append(lp.box(f"RD_antB{s}", "antler", (0.035, 0.035, 0.22),
                                 loc=(s * 0.16, hy, hz + 0.22), rot=(0.7, s * 0.2, 0)))
        head_parts.append(lp.box(f"RD_antC{s}", "antler", (0.035, 0.035, 0.2),
                                 loc=(s * 0.27, hy + 0.05, hz + 0.39), rot=(-0.3, s * 0.9, 0)))
    head = lp.join("Reindeer_Head", head_parts)
    head.location = (0, -0.42, 0.98)
    lp.parent(head, body)
    return asset(body)


def rocks():
    for name, r, seed in (("Rock_A", 0.6, 1), ("Rock_B", 0.45, 2)):
        rng = lp.rng_for(name)
        stone = lp.ico(name, "stone", r, 1, loc=(0, 0, r * 0.45), scale=(1.2, 1.0, 0.8), rng=rng,
                       jit=r * 0.18)
        cap = lp.ico(f"{name}_cap", "snow", r * 0.8, 1, loc=(0, 0, r * 0.9),
                     scale=(1.15, 0.95, 0.35), rng=rng, jit=r * 0.08)
        asset(lp.join(name, [stone, cap]))
        del seed


def small_props():
    rng = lp.rng_for("props")
    asset(lp.join("Stump", [
        lp.cone("St_body", "wood", 0.32, 0.28, 0.38, sides=8),
        lp.cone("St_top", "snow", 0.28, 0.22, 0.06, sides=8, loc=(0, 0, 0.38)),
    ]))
    logs = []
    for k, (x, z) in enumerate(((-0.17, 0.0), (0.17, 0.0), (0.0, 0.28))):
        logs.append(lp.cone(f"Log{k}", "wood", 0.16, 0.16, 0.9, sides=7, loc=(x, 0.45, z + 0.16),
                            rot=(math.pi / 2, 0, 0)))
        logs.append(lp.cone(f"LogEnd{k}", "woodLight", 0.13, 0.13, 0.01, sides=7,
                            loc=(x, -0.46, z + 0.16), rot=(math.pi / 2, 0, 0)))
    logs.append(lp.box("Log_snow", "snow", (0.6, 0.8, 0.06), loc=(0, 0, 0.58)))
    asset(lp.join("Logs", logs))
    asset(lp.join("Snowman", [
        lp.ico("SM_a", "snow", 0.42, 1, loc=(0, 0, 0.36), rng=rng, jit=0.02),
        lp.ico("SM_b", "snow", 0.3, 1, loc=(0, 0, 0.92), rng=rng, jit=0.02),
        lp.ico("SM_c", "snow", 0.22, 1, loc=(0, 0, 1.33), rng=rng, jit=0.015),
        lp.cone("SM_nose", "carrot", 0.05, 0.0, 0.22, sides=5, loc=(0, -0.2, 1.34),
                rot=(math.pi / 2, 0, 0)),
        lp.uvsphere("SM_e1", "coal", 0.03, 5, 3, loc=(-0.08, -0.19, 1.42)),
        lp.uvsphere("SM_e2", "coal", 0.03, 5, 3, loc=(0.08, -0.19, 1.42)),
        lp.torus("SM_scarf", "berry", 0.24, 0.06, 10, 4, loc=(0, 0, 1.13)),
        lp.cone("SM_hat", "coal", 0.15, 0.15, 0.22, sides=8, loc=(0, 0, 1.5)),
        lp.cone("SM_brim", "coal", 0.24, 0.24, 0.03, sides=8, loc=(0, 0, 1.5)),
    ]))
    asset(lp.join("Sled", [
        lp.box("SL_seat", "berry", (0.5, 1.0, 0.08), loc=(0, 0, 0.22)),
        lp.box("SL_r1", "woodDark", (0.05, 1.1, 0.05), loc=(-0.2, 0, 0.02)),
        lp.box("SL_r2", "woodDark", (0.05, 1.1, 0.05), loc=(0.2, 0, 0.02)),
        lp.box("SL_l1", "woodDark", (0.05, 0.05, 0.2), loc=(-0.2, 0.3, 0.04)),
        lp.box("SL_l2", "woodDark", (0.05, 0.05, 0.2), loc=(0.2, 0.3, 0.04)),
        lp.box("SL_l3", "woodDark", (0.05, 0.05, 0.2), loc=(-0.2, -0.3, 0.04)),
        lp.box("SL_l4", "woodDark", (0.05, 0.05, 0.2), loc=(0.2, -0.3, 0.04)),
        lp.cone("SL_curl1", "woodDark", 0.03, 0.03, 0.25, sides=4, loc=(-0.2, -0.55, 0.02),
                rot=(-0.6, 0, 0)),
        lp.cone("SL_curl2", "woodDark", 0.03, 0.03, 0.25, sides=4, loc=(0.2, -0.55, 0.02),
                rot=(-0.6, 0, 0)),
    ]))
    asset(lp.join("Hay", [
        lp.box("Hay_b", "straw", (0.8, 0.5, 0.45)),
        lp.box("Hay_s", "snow", (0.7, 0.42, 0.06), loc=(0, 0, 0.45)),
        lp.box("Hay_t1", "woodDark", (0.03, 0.52, 0.47), loc=(-0.22, 0, 0)),
        lp.box("Hay_t2", "woodDark", (0.03, 0.52, 0.47), loc=(0.22, 0, 0)),
    ]))
    asset(lp.ico("Drift", "snow", 0.7, 1, loc=(0, 0, 0.0), scale=(1.3, 1.0, 0.45), rng=rng,
                 jit=0.06))
    ice = []
    for k, (x, ln) in enumerate(((-0.12, 0.5), (0.0, 0.75), (0.13, 0.42))):
        ice.append(lp.cone(f"Ic{k}", "ice", 0.06, 0.0, ln, sides=5, loc=(x, 0, 0),
                           rot=(math.pi, 0, 0)))
    asset(lp.join("Icicles", ice))


def clip_band_edge(points, edge, sign):
    clipped = []
    for (a, v), (b, w) in zip(points, points[1:] + points[:1]):
        keep_a = (v - edge) * sign >= 0
        keep_b = (w - edge) * sign >= 0
        if keep_a:
            clipped.append((a, v))
        if keep_a != keep_b:
            clipped.append((a.lerp(b, (edge - v) / (w - v)), edge))
    return clipped


def ice_fracture(name, ice, slope, width, rng):
    """Clip a narrow, irregular band to the real faces, sharing its crossings at each edge."""
    cx, cy, height = slope
    centre = Vector((0, 0, 0.42))
    vertices = ice.data.vertices
    values = [v.co.z - height + v.co.x * cx + v.co.y * cy + rng.uniform(-0.15, 0.15)
              for v in vertices]
    bm = bmesh.new()
    for face in ice.data.polygons:
        points = [(vertices[i].co, values[i]) for i in face.vertices]
        if min(v for _, v in points) > width or max(v for _, v in points) < -width:
            continue
        band = clip_band_edge(clip_band_edge(points, -width, 1), width, -1)

        def surface_vertex(p):
            # A hair above the surface to avoid z-fighting, including at the shared edges.
            return bm.verts.new(p + (p - centre).normalized() * 0.002)

        if len(band) >= 3:
            bm.faces.new([surface_vertex(p) for p, _ in band])
        if len(band) == 4 and rng.random() < 0.65:
            start = sum((p for p, _ in band), Vector()) / len(band)
            end = start.lerp(max(points, key=lambda pv: abs(pv[1]))[0], 0.58)
            offset = face.normal.cross(end - start).normalized() * width * 0.44
            bm.faces.new([surface_vertex(p) for p in (start + offset, start - offset, end)])
    return lp.new_object(name, bm, "iceCrack")


def frozen_presents(rng):
    ice = lp.ico("Ice_Block", "ice", 0.5, 1, loc=(0, 0, 0.42), scale=(1.0, 1.0, 0.9), rng=rng,
                 jit=0.05)
    cap = lp.ico("IB_snow", "snow", 0.36, 1, loc=(0.04, 0.02, 0.8), scale=(1.1, 1.0, 0.28),
                 rng=rng, jit=0.03)
    crack_rng = lp.rng_for("ice-fractures")
    cracks = [ice_fracture("Ice_Crack_1", ice, (0.53, -0.1, 0.42), 0.012, crack_rng),
              ice_fracture("Ice_Crack_2", ice, (-0.55, 0.72, 0.47), 0.016, crack_rng)]
    block = lp.join("Ice_Block", [ice, cap])
    for crack in cracks:
        lp.parent(crack, block)
    return block


def frozen_boat():
    rng = lp.rng_for("frozen-boat")
    # The sheer line: a pointed, raised bow, flared sides and a flat transom.
    sheer = [(0, -1.08, 0.57), (0.25, -0.83, 0.48), (0.45, -0.41, 0.42),
             (0.49, 0.13, 0.4), (0.43, 0.64, 0.43), (0.33, 0.87, 0.46),
             (-0.33, 0.87, 0.46), (-0.43, 0.64, 0.43), (-0.49, 0.13, 0.4),
             (-0.45, -0.41, 0.42), (-0.25, -0.83, 0.48)]
    bm = bmesh.new()
    woods = ("woodDark", "wood", "woodLight")
    # Outside bottom, strakes, gunwale and the sloped inside down to the floorboards.
    profile = [(0.56, 0.79, 0.025, 0), (0.81, 0.9, 0.15, 0.15),
               (0.95, 0.98, 0.3, 0.5), (1, 1, 0.4, 1), (0.88, 0.95, 0.4, 1),
               (0.63, 0.81, 0.1, 0.15)]
    rings = [[bm.verts.new((x * sx, y * sy, z + (sz - 0.4) * bow)) for x, y, sz in sheer]
             for sx, sy, z, bow in profile]
    bm.faces.new(rings[0]).material_index = 0
    for a, b, material in zip(rings, rings[1:], (0, 1, 1, 0, 2)):
        for i in range(len(sheer)):
            j = (i + 1) % len(sheer)
            bm.faces.new((a[i], a[j], b[j], b[i])).material_index = material
    bm.faces.new(rings[-1]).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hull = lp.new_object("Boat", bm, woods[0])
    for material in woods[1:]:
        hull.data.materials.append(lp.mat(material))
    parts = [hull]
    for k, (width, y) in enumerate(((0.65, -0.44), (0.82, 0.16), (0.63, 0.66))):
        parts.append(lp.box(f"BO_thwart{k}", "woodLight", (width, 0.15, 0.052),
                            loc=(0, y, 0.31)))
    parts.append(lp.ico("BO_snow", "snow", 0.26, 1, loc=(0, -0.67, 0.25),
                        scale=(0.9, 1.05, 0.3), rng=rng, jit=0.025))
    parts.append(lp.ico("BO_stern_snow", "snow", 0.24, 1, loc=(-0.13, 0.73, 0.39),
                        scale=(1.1, 0.53, 0.25), rng=rng, jit=0.02))

    # An oar rests across the gunwale; its blade and shaft share one axis.
    grip, neck = Vector((-0.22, -0.18, 0.59)), Vector((0.78, 0.35, 0.27))
    d = neck - grip
    yaw = math.atan2(d.x, d.y)
    pitch = math.atan2(d.z, math.hypot(d.x, d.y))
    parts.append(lp.box("BO_oar", "woodDark", (0.04, d.length, 0.04),
                        loc=(grip + neck) * 0.5, rot=(pitch, 0, -yaw)))
    parts.append(lp.box("BO_blade", "wood", (0.15, 0.28, 0.035),
                        loc=neck + d.normalized() * 0.11, rot=(pitch, 0, -yaw)))
    boat = lp.join("Boat", parts)
    boat.rotation_euler = (math.radians(3), math.radians(8), 0)
    apply_transform(boat)
    # Small jagged pressure ridges touch the hull, rather than a slab under the boat.
    ice = [lp.ico(f"BO_ridge{k}", "ice", rng.uniform(0.12, 0.2), 1,
                  loc=(x, y, 0.025), scale=(0.8, 1.25, 0.45), rng=rng, jit=0.025)
           for k, (x, y) in enumerate(((0.34, -0.59), (0.41, -0.42), (0.45, -0.23),
                                       (-0.37, 0.39), (-0.36, 0.56), (-0.31, 0.75),
                                       (0.15, 0.79)))]
    return lp.join("Boat", [boat, *ice])


def lakes_props():
    rng = lp.rng_for("lakes")
    asset(frozen_presents(rng))

    # A lean-to: tall posts in front, the roof sloping down to a low log wall at the back.
    slope = math.atan2(0.9, 1.05)
    parts = []
    for x in (-0.78, 0.78):
        parts.append(lp.cone(f"SH_post{x}", "woodDark", 0.07, 0.06, 1.32, sides=6,
                             loc=(x, -0.48, 0)))
    for k in range(3):
        parts.append(lp.cone(f"SH_wall{k}", "wood", 0.08, 0.08, 1.7, sides=6,
                             loc=(-0.85, 0.52, 0.08 + k * 0.15), rot=(0, math.pi / 2, 0)))
    parts.append(lp.box("SH_roof", "wood", (1.8, 1.42, 0.06), loc=(0, 0.02, 0.86),
                        rot=(-slope, 0, 0)))
    parts.append(lp.box("SH_roofsnow", "snow", (1.86, 1.36, 0.07), loc=(0, 0.06, 0.92),
                        rot=(-slope, 0, 0)))
    parts.append(lp.box("SH_bench", "woodLight", (1.1, 0.3, 0.08), loc=(0, 0.18, 0.3)))
    parts.append(lp.ico("SH_drift", "snow", 0.45, 1, loc=(0.98, 0.25, 0), scale=(0.8, 1.4, 0.5),
                        rng=rng, jit=0.04))
    asset(lp.join("Shelter", parts))

    stones = []
    for k in range(7):
        a = k / 7 * math.tau
        stones.append(lp.ico(f"CF_st{k}", "stone", 0.1, 1, loc=(math.cos(a) * 0.32,
                                                              math.sin(a) * 0.32, 0.04),
                             scale=(1.2, 1, 0.7), rng=rng, jit=0.02))
    for k in range(4):
        a = k / 4 * math.tau + 0.4
        stones.append(lp.cone(f"CF_wood{k}", "woodDark", 0.045, 0.03, 0.5, sides=5,
                              loc=(math.cos(a) * 0.2, math.sin(a) * 0.2, 0.02),
                              rot=(math.sin(a) * 1.1, -math.cos(a) * 1.1, 0)))
    fire = lp.join("Campfire", stones)
    flame = lp.join("Campfire_Flame", [
        lp.cone("CF_f1", "flame_glow", 0.17, 0.0, 0.5, sides=5, loc=(0, 0, 0.05)),
        lp.cone("CF_f2", "warm_glow", 0.1, 0.0, 0.34, sides=5, loc=(0.06, 0.03, 0.05),
                rot=(0, 0.2, 0.4)),
        lp.cone("CF_f3", "flame_glow", 0.09, 0.0, 0.3, sides=5, loc=(-0.07, -0.02, 0.05),
                rot=(0.2, -0.2, 0)),
    ])
    lp.parent(flame, fire)
    asset(fire)

    reeds = []
    for k in range(9):
        x, y = rng.uniform(-0.3, 0.3), rng.uniform(-0.3, 0.3)
        h = rng.uniform(0.6, 1.05)
        tilt = (rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), 0)
        reeds.append(lp.cone(f"RE_{k}", "reed", 0.02, 0.008, h, sides=4, loc=(x, y, 0),
                             rot=tilt))
        if k % 3 == 0:
            reeds.append(lp.cone(f"RE_h{k}", "woodDark", 0.035, 0.03, 0.16, sides=5,
                                 loc=(x + tilt[1] * h, y - tilt[0] * h, h * 0.86), rot=tilt))
    reeds.append(lp.ico("RE_snow", "snow", 0.35, 1, loc=(0, 0, 0), scale=(1.1, 1.0, 0.3),
                        rng=rng, jit=0.03))
    asset(lp.join("Reeds", reeds))

    asset(frozen_boat())

    sheet = lp.box("Letter", "paper", (0.36, 0.26, 0.015), loc=(0, 0, 0.01))
    seal = lp.cone("LE_seal", "berry", 0.04, 0.04, 0.012, sides=8, loc=(0, -0.02, 0.018))
    lines = [lp.box(f"LE_l{k}", "ink", (0.26 - k * 0.05, 0.012, 0.004),
                    loc=(-0.02, 0.07 - k * 0.04, 0.019)) for k in range(3)]
    asset(lp.join("Letter", [sheet, seal, *lines]))


def bridge_deck(name, slat, rng, broken=False):
    """One bridge tile: four slats across, two stringers, hand ropes on both sides."""
    parts = []
    for k, y in enumerate((-0.375, -0.125, 0.125, 0.375)):
        if broken and k == 0:
            continue
        w = 0.92 - rng.uniform(0, 0.05)
        tilt = (0, rng.uniform(-0.03, 0.03), rng.uniform(-0.04, 0.04))
        parts.append(lp.box(f"{name}_s{k}", slat, (w, 0.2, 0.07), loc=(0, y, -0.07), rot=tilt))
    length = 0.75 if broken else 1.0
    y0 = 0.125 if broken else 0.0
    for x in (-0.42, 0.42):
        parts.append(lp.box(f"{name}_str{x}", "woodDark", (0.07, length, 0.07),
                            loc=(x, y0, -0.15)))
        parts.append(lp.box(f"{name}_rope{x}", "rope", (0.035, length, 0.035),
                            loc=(x * 1.12, y0, 0.55)))
        for y in ((0.0,) if not broken else (0.25,)):
            parts.append(lp.box(f"{name}_hang{x}{y}", "rope", (0.025, 0.025, 0.6),
                                loc=(x * 1.08, y, -0.06)))
    return parts


def bridges_props():
    rng = lp.rng_for("bridges")
    asset(lp.join("Bridge_Plank", bridge_deck("BP", "wood", rng)))
    ice = bridge_deck("BI", "iceBridge", rng)
    ice.append(lp.ico("BI_frost", "snow", 0.16, 1, loc=(0.22, 0.3, 0.0), scale=(1.3, 0.8, 0.18),
                      rng=rng, jit=0.02))
    asset(lp.join("Bridge_Ice", ice))
    cracks = []
    for k, (x, y, a, ln) in enumerate(((-0.2, -0.3, 0.5, 0.5), (0.15, 0.05, -0.7, 0.6),
                                       (0.05, 0.32, 0.2, 0.42), (-0.25, 0.12, 1.2, 0.3))):
        cracks.append(lp.box(f"BC{k}", "iceCrack", (0.02, ln, 0.006), loc=(x, y, 0.001),
                             rot=(0, 0, a)))
    asset(lp.join("Bridge_Ice_Crack", cracks))

    post = [lp.cone("BPo_post", "woodDark", 0.08, 0.065, 0.78, sides=6),
            lp.torus("BPo_knot", "rope", 0.085, 0.03, seg=10, sides=4, loc=(0, 0, 0.55)),
            lp.ico("BPo_snow", "snow", 0.08, 1, loc=(0, 0, 0.78), scale=(1.1, 1.1, 0.5),
                   rng=rng, jit=0.01)]
    asset(lp.join("Bridge_Post", post))

    # A torn end: a stub of deck and ropes hanging down into the abyss on the -y side.
    torn = bridge_deck("BB", "wood", rng, broken=True)
    for k, (x, ln, ang) in enumerate(((-0.46, 1.4, 0.15), (0.46, 1.1, -0.2), (-0.1, 0.9, 0.3))):
        torn.append(lp.box(f"BB_dangle{k}", "rope", (0.03, 0.03, ln), loc=(x, -0.25, -ln),
                           rot=(ang, 0, 0)))
    torn.append(lp.box("BB_slat_hang", "wood", (0.6, 0.07, 0.2), loc=(0.2, -0.3, -0.95),
                       rot=(0.3, 0.2, 0.15)))
    torn.append(lp.box("BB_splinter", "woodLight", (0.12, 0.18, 0.05), loc=(-0.3, -0.05, -0.06),
                       rot=(0, 0, 0.6)))
    asset(lp.join("Bridge_Broken", torn))

    # A sturdy frosted board from the camp: wood, like every safe deck (blue ice is fragile).
    plank = []
    for k, (z, m) in enumerate(((0.0, "wood"), (0.075, "woodLight"))):
        plank.append(lp.box(f"PL_{k}", m, (0.95, 0.24, 0.07),
                            loc=(0.02 * k, 0.01 * k, z), rot=(0, 0, 0.04 * k)))
    plank.append(lp.box("PL_frost", "snow", (0.7, 0.2, 0.02), loc=(0.05, 0.01, 0.145)))
    for x in (-0.3, 0.3):
        plank.append(lp.box(f"PL_rope{x}", "rope", (0.05, 0.27, 0.17), loc=(x, 0, -0.01)))
    asset(lp.join("Plank", plank))

    beacon = [
        lp.lathe("BE_base", "rockColdLight", [(0.34, 0), (0.36, 0.12), (0.28, 0.2), (0.22, 0.62),
                                               (0.27, 0.68)], sides=7),
        lp.lathe("BE_bowl", "iron", [(0.12, 0.66), (0.3, 0.76), (0.36, 0.92), (0.33, 0.95),
                                     (0.27, 0.8), (0.1, 0.74)], sides=10, cap=False),
        lp.ico("BE_snow", "snow", 0.2, 1, loc=(0.18, -0.12, 0.12), scale=(1.2, 1.0, 0.35),
               rng=rng, jit=0.02),
    ]
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        beacon.append(lp.box(f"BE_log{k}", "woodDark", (0.08, 0.36, 0.08),
                             loc=(math.cos(a) * 0.08, math.sin(a) * 0.08, 0.8),
                             rot=(0.55, 0, a)))
    base = lp.join("Beacon", beacon)
    fire = lp.join("Beacon_Fire", [
        lp.cone("BF_a", "flame_glow", 0.2, 0.0, 0.55, sides=6, loc=(0, 0, 0.85)),
        lp.cone("BF_b", "warm_glow", 0.11, 0.0, 0.38, sides=5, loc=(0.05, 0.03, 0.88)),
        lp.cone("BF_c", "flame_glow", 0.1, 0.0, 0.32, sides=5, loc=(-0.1, -0.06, 0.86)),
    ])
    lp.parent(fire, base)
    asset(base)

    rock = lp.ico("Cliff_Rock", "rockCold", 0.45, 1, loc=(0, 0, 0.25), scale=(1.2, 0.9, 0.8),
                  rng=rng, jit=0.12)
    cap = lp.ico("CR_snow", "snow", 0.32, 1, loc=(0.05, 0, 0.55), scale=(1.2, 1.0, 0.3),
                 rng=rng, jit=0.04)
    asset(lp.join("Cliff_Rock", [rock, cap]))

    spires = []
    for k, (x, y, h, r, tx, ty) in enumerate(((0, 0, 0.9, 0.12, 0, 0), (0.15, 0.08, 0.55, 0.09,
                                                                        0.25, 0.1),
                                             (-0.12, 0.1, 0.62, 0.08, -0.3, 0.15),
                                             (0.04, -0.14, 0.45, 0.07, 0.1, -0.3))):
        spires.append(lp.cone(f"IS_{k}", "iceBridge", r, 0.0, h, sides=5, loc=(x, y, 0),
                              rot=(ty, tx, 0)))
    spires.append(lp.ico("IS_snow", "snow", 0.2, 1, loc=(0, 0, 0), scale=(1.3, 1.2, 0.3),
                         rng=rng, jit=0.02))
    asset(lp.join("Ice_Spire", spires))

    # Trukdis #5: the Grinch's gate across a way and the three parts of its key. The frame stays;
    # the two leaves swing open from their pillars and the padlock with its chain drops away.
    gate = []
    for side in (-1, 1):
        x = side * 0.58
        gate += [
            # Narrower than 0.36: its inner side would lie in the plane of the door's stile.
            lp.box(f"GA_foot{side}", "rockCold", (0.34, 0.36, 0.14), loc=(x, 0, 0)),
            lp.box(f"GA_pillar{side}", "rockColdLight", (0.24, 0.24, 1.3), loc=(x, 0, 0.14)),
            lp.box(f"GA_band{side}", "iron", (0.27, 0.27, 0.06), loc=(x, 0, 0.95)),
            lp.box(f"GA_band_lo{side}", "iron", (0.27, 0.27, 0.05), loc=(x, 0, 0.3)),
            lp.cone(f"GA_cap{side}", "rockCold", 0.21, 0.07, 0.16, sides=4, loc=(x, 0, 1.44),
                    rot=(0, 0, math.pi / 4)),
            lp.ico(f"GA_snow{side}", "snow", 0.14, 1, loc=(x, 0, 1.6), scale=(1.1, 1.1, 0.4),
                   rng=rng, jit=0.01),
        ]
        for k in range(3):
            gate.append(lp.cone(f"GA_icicle{side}{k}", "iceBridge", 0.025, 0.0, 0.16 + 0.05 * k,
                                sides=4, loc=(x - 0.07 + 0.07 * k, -0.14, 1.28),
                                rot=(math.pi, 0, 0)))
    # Iron arch between the pillar tops: a half ring of quads (each a convex prism).
    n = 8
    for k in range(n):
        pts = []
        for a_, rx, rz in ((k, 0.6, 0.36), (k + 1, 0.6, 0.36), (k + 1, 0.5, 0.27), (k, 0.5, 0.27)):
            t = math.pi * a_ / n
            pts.append((-math.cos(t) * rx, 1.42 + math.sin(t) * rz))
        gate.append(lp.prism(f"GA_arch{k}", "iron" if k % 2 else "grinchDark", pts, 0.1))
    gate.append(lp.torus("GA_emblem_ring", "gold", 0.1, 0.022, seg=12, sides=4,
                         rot=(math.pi / 2, 0, 0), loc=(0, 0, 1.86)))
    gate.append(lp.ico("GA_emblem", "grinch", 0.075, 1, loc=(0, 0, 1.86), scale=(1, 0.6, 1)))
    frame = lp.join("Gate", gate)

    def leaf(name, sign):
        """One door leaf; its hinge (the object's origin) is at its pillar, it reaches to x = 0."""
        w = 0.46
        parts = [lp.box(f"{name}_stile", "iron", (0.06, 0.06, 1.1), loc=(sign * 0.03, 0, 0.05)),
                 lp.box(f"{name}_edge", "iron", (0.06, 0.07, 1.1), loc=(sign * (w - 0.03), 0, 0.05))]
        for z in (0.08, 0.55, 1.02):
            parts.append(lp.box(f"{name}_rail{z}", "iron", (w, 0.05, 0.05),
                                loc=(sign * w / 2, 0, z)))
        for k in range(3):
            x = sign * (0.12 + k * 0.11)
            parts.append(lp.box(f"{name}_bar{k}", "iron", (0.035, 0.035, 1.05), loc=(x, 0, 0.08)))
            parts.append(lp.cone(f"{name}_tip{k}", "gold", 0.04, 0.0, 0.13, sides=4,
                                 loc=(x, 0, 1.12)))
        # A diagonal brace and a curl of iron in the lower panel.
        parts.append(lp.box(f"{name}_brace", "iron", (0.035, 0.035, 0.62),
                            loc=(sign * 0.04, 0, 0.1), rot=(0, sign * 0.62, 0)))
        parts.append(lp.torus(f"{name}_curl", "iron", 0.07, 0.014, seg=10, sides=4,
                              rot=(math.pi / 2, 0, 0), loc=(sign * 0.23, 0, 0.8)))
        parts.append(lp.box(f"{name}_plate", "grinchDark", (0.1, 0.09, 0.28),
                            loc=(sign * (w - 0.06), 0, 0.36)))
        ob = lp.join(name, parts)
        ob.location = (-sign * w, 0, 0)
        lp.parent(ob, frame)
        return ob

    leaf("Gate_Door_L", 1)
    leaf("Gate_Door_R", -1)

    # The padlock hangs on a chain across both leaves, with three key slots on each face.
    # The body rises 1 cm above the middle door rails (top at 0.6) that run through it.
    lock = [lp.box("GL_body", "gold", (0.26, 0.15, 0.25), loc=(0, 0, 0.36)),
            lp.box("GL_band", "brass", (0.28, 0.16, 0.04), loc=(0, 0, 0.5))]
    for face in (-1, 1):
        for k, (x, z) in enumerate(((-0.07, 0.44), (0.07, 0.44), (0, 0.4))):
            lock.append(lp.box(f"GL_slot{face}{k}", "coal", (0.04, 0.02, 0.05),
                               loc=(x, face * 0.075, z)))
        lock.append(lp.ico(f"GL_gem{face}", "grinch", 0.03, 1, loc=(0, face * 0.08, 0.5)))
    for k in range(9):
        x = -0.4 + k * 0.1
        lock.append(lp.torus(f"GL_link{k}", "iron", 0.045, 0.012, seg=8, sides=4,
                             loc=(x, 0, 0.56), rot=(math.pi / 2 if k % 2 else 0, 0, 0)))
    padlock = lp.join("Gate_Lock", lock)
    lp.parent(padlock, frame)
    shackle = [lp.torus("GS_ring", "iron", 0.085, 0.022, seg=12, sides=5,
                        rot=(math.pi / 2, 0, 0), loc=(0, 0, 0.6))]
    lp.parent(lp.join("Gate_Shackle", shackle), frame)
    asset(frame)

    # Trukdis #4: a wooden road sign the Grinch turned round. The arrow board (Road_Sign_Head,
    # turning about the post) points one way while its painted arrow points back the other.
    rng = lp.rng_for("road_sign")
    sign = [
        lp.ico("RS_stone", "stone", 0.17, 1, loc=(0, 0, 0.03), scale=(1.2, 1.0, 0.45),
               rng=rng, jit=0.03),
        lp.ico("RS_drift", "snow", 0.24, 1, loc=(0.03, -0.02, 0.0), scale=(1.3, 1.1, 0.32),
               rng=rng, jit=0.03),
        lp.box("RS_post", "woodDark", (0.09, 0.09, 1.08), loc=(0, 0, 0.0)),
        lp.cone("RS_cap", "woodDark", 0.075, 0.0, 0.08, sides=4, loc=(0, 0, 1.08),
                rot=(0, 0, math.pi / 4)),
        lp.ico("RS_capsnow", "snow", 0.07, 1, loc=(0, 0, 1.13), scale=(1.2, 1.2, 0.5),
               rng=rng, jit=0.01),
    ]
    for k, z in enumerate((0.22, 0.6)):
        sign.append(lp.torus(f"RS_rope{k}", "rope", 0.062, 0.014, seg=8, sides=4,
                             loc=(0, 0, z)))
    body = lp.join("Road_Sign", sign)

    head_y = 0.84
    arrow_board = [(-0.36, -0.13), (0.24, -0.13), (0.38, 0.0), (0.24, 0.13), (-0.36, 0.13)]
    head = [lp.prism("RSH_board", "wood", [(x, head_y + z) for x, z in arrow_board], 0.05)]
    # Two planks: a dark seam along the middle and the nails holding them to the post.
    for face in (-1, 1):
        y = face * 0.027
        head.append(lp.box(f"RSH_seam{face}", "woodDark", (0.62, 0.006, 0.012),
                           loc=(-0.04, y, head_y - 0.006)))
        for x in (-0.3, 0.0):
            for z in (-0.07, 0.07):
                head.append(lp.box(f"RSH_nail{face}{x}{z}", "iron", (0.018, 0.008, 0.018),
                                   loc=(x, y, head_y + z - 0.009)))
        # The painted arrow points back, against the board: the Grinch's doing.
        head.append(lp.box(f"RSH_shaft{face}", "berry_glow", (0.3, 0.008, 0.05),
                           loc=(0.02, y * 1.05, head_y - 0.025)))
        head.append(lp.prism(f"RSH_tip{face}", "berry_glow",
                             [(-0.13, head_y - 0.085), (-0.13, head_y + 0.085),
                              (-0.25, head_y)], 0.008, loc=(0, y * 1.05, 0)))
        # Three green claw marks across the corner.
        for k in range(3):
            head.append(lp.box(f"RSH_claw{face}{k}", "grinch", (0.012, 0.007, 0.12),
                               loc=(0.17 + k * 0.035, y * 1.1, head_y - 0.08),
                               rot=(0, 0.5, 0)))
    head.append(lp.ico("RSH_snow", "snow", 0.2, 1, loc=(-0.06, 0, head_y + 0.13),
                       scale=(1.7, 0.2, 0.18), rng=rng, jit=0.01))
    sign_head = lp.join("Road_Sign_Head", head)
    # Nailed to the front of the post, not through it.
    sign_head.location = (0, -0.072, 0)
    lp.parent(sign_head, body)
    asset(body)

    asset(lp.join("Key_Part_1", [
        lp.torus("KP1_ring", "gold", 0.13, 0.035, seg=12, sides=5, rot=(math.pi / 2, 0, 0),
                 loc=(0, 0, 0.17)),
        lp.ico("KP1_gem", "grinch", 0.04, 1, loc=(0, 0, 0.17)),
    ]))
    asset(lp.join("Key_Part_2", [
        lp.cone("KP2_shaft", "gold", 0.035, 0.035, 0.34, sides=6, rot=(math.pi / 2, 0, 0),
                loc=(0, 0.17, 0.05)),
        lp.cone("KP2_collar", "gold", 0.055, 0.055, 0.04, sides=6, rot=(math.pi / 2, 0, 0),
                loc=(0, 0.15, 0.05)),
    ]))
    asset(lp.join("Key_Part_3", [
        lp.box("KP3_spine", "gold", (0.05, 0.2, 0.05), loc=(0, 0, 0.03)),
        lp.box("KP3_tooth1", "gold", (0.1, 0.05, 0.05), loc=(0.06, -0.06, 0.03)),
        lp.box("KP3_tooth2", "gold", (0.07, 0.05, 0.05), loc=(0.045, 0.02, 0.03)),
        lp.box("KP3_tooth3", "gold", (0.12, 0.04, 0.05), loc=(0.07, 0.08, 0.03)),
    ]))


def stick(name, material, a, b, r=0.012):
    """A thin square rod from point a to point b (straw ornaments, claws)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    ob = lp.box(name, material, (r * 2, r * 2, d.length))
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler()
    ob.rotation_euler = rot
    ob.location = a
    apply_all(ob)
    return ob


def cave_props():
    """Globe 4, the Grinch's cave on the Ice Mountain."""
    rng = lp.rng_for("cave")

    # The old campfire at the foot: a ring of stones, charred logs, ash and an ember still glowing.
    fire = []
    for k in range(8):
        a = k / 8 * math.tau + rng.uniform(-0.15, 0.15)
        fire.append(lp.ico(f"OC_stone{k}", "stone" if k % 3 else "stoneLight", 0.09, 1,
                           loc=(math.cos(a) * 0.32, math.sin(a) * 0.32, 0.03),
                           scale=(1.2, 1.0, 0.75), rng=rng, jit=0.02))
    fire.append(lp.cone("OC_ash", "stoneLight", 0.26, 0.12, 0.05, sides=8))
    for k, a in enumerate((0.3, 2.4, 4.3)):
        # Charred ends meeting over the ash, their far ends on the stones.
        fire.append(stick(f"OC_log{k}", "coal", (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.1),
                          (math.cos(a) * 0.03, math.sin(a) * 0.03, 0.05), r=0.035))
    base = lp.join("Old_Campfire", fire)
    ember = lp.join("Old_Campfire_Ember", [
        lp.ico("OCE_a", "ember_glow", 0.06, 1, loc=(0.0, 0.0, 0.07), scale=(1.3, 1.0, 0.7),
               rng=rng, jit=0.01),
        lp.ico("OCE_b", "flame_glow", 0.04, 1, loc=(0.07, 0.04, 0.065), rng=rng, jit=0.01),
        lp.ico("OCE_c", "ember_glow", 0.035, 1, loc=(-0.06, 0.05, 0.06), rng=rng, jit=0.01),
    ])
    lp.parent(ember, base)
    asset(base)

    # The ember the elf carries: a glowing coal in a little iron pot with a handle.
    pot = [
        lp.lathe("EP_pot", "iron", [(0.05, 0), (0.09, 0.02), (0.1, 0.08), (0.085, 0.1)],
                 sides=8, cap=False),
        lp.lathe("EP_in", "coal", [(0.08, 0.075), (0.02, 0.04)], sides=8, cap=False),
        lp.torus("EP_handle", "iron", 0.09, 0.012, seg=10, sides=4, loc=(0, 0, 0.1),
                 rot=(math.pi / 2, 0, 0)),
    ]
    pot_base = lp.join("Ember_Pot", pot)
    glow = lp.join("Ember_Pot_Glow", [
        lp.ico("EPG_a", "ember_glow", 0.05, 1, loc=(0, 0, 0.07), scale=(1.2, 1.2, 0.7),
               rng=rng, jit=0.01),
        lp.cone("EPG_f", "flame_glow", 0.035, 0.0, 0.09, sides=5, loc=(0.01, 0, 0.09)),
    ])
    lp.parent(glow, pot_base)
    asset(pot_base)

    # The big old lantern at the cave mouth: an iron post, a cage of glass, unlit until the ember.
    lantern = [
        lp.ico("BL_foot", "caveRockLight", 0.26, 1, loc=(0, 0, 0.05), scale=(1.1, 1.0, 0.5),
               rng=rng, jit=0.03),
        lp.cone("BL_post", "iron", 0.06, 0.05, 1.3, sides=6, loc=(0, 0, 0.1)),
        lp.box("BL_base", "iron", (0.36, 0.36, 0.05), loc=(0, 0, 1.4)),
        lp.cone("BL_roof", "iron", 0.3, 0.04, 0.24, sides=4, loc=(0, 0, 1.94),
                rot=(0, 0, math.pi / 4)),
        lp.torus("BL_ring", "iron", 0.06, 0.015, seg=10, sides=4, loc=(0, 0, 2.21),
                 rot=(math.pi / 2, 0, 0)),
        lp.ico("BL_snow", "snow", 0.16, 1, loc=(0, 0, 2.06), scale=(1.4, 1.4, 0.4),
               rng=rng, jit=0.02),
    ]
    for sx in (-1, 1):
        for sy in (-1, 1):
            lantern.append(lp.box(f"BL_bar{sx}{sy}", "iron", (0.035, 0.035, 0.5),
                                  loc=(sx * 0.155, sy * 0.155, 1.45)))
    for k in range(3):
        lantern.append(lp.cone(f"BL_icicle{k}", "caveIce", 0.025, 0.0, 0.18 + 0.06 * k, sides=4,
                               loc=(-0.16 + 0.16 * k, -0.2, 1.94), rot=(math.pi, 0, 0)))
    lant = lp.join("Big_Lantern", lantern)
    glass = lp.join("Big_Lantern_Glass", [
        lp.box("BLG", "warm_glow", (0.27, 0.27, 0.44), loc=(0, 0, 1.47)),
    ])
    lp.parent(glass, lant)
    flame = lp.join("Big_Lantern_Flame", [
        lp.cone("BLF_a", "flame_glow", 0.07, 0.0, 0.24, sides=6, loc=(0, 0, 1.5)),
        lp.cone("BLF_b", "warm_glow", 0.04, 0.0, 0.16, sides=5, loc=(0.02, 0.01, 1.52)),
    ])
    lp.parent(flame, lant)
    asset(lant)

    # The icicle curtain over the mouth: 1 m wide, a lintel of rock and ice to the floor.
    curtain = [lp.box("IC_lintel", "caveRock", (1.1, 0.34, 0.16), loc=(0, 0, 2.26))]
    n = 11
    for k in range(n):
        x = -0.47 + 0.94 * k / (n - 1)
        ln = 2.25 - rng.uniform(0.0, 0.5) - (0.3 if k % 3 == 1 else 0)
        for row, y in enumerate((-0.07, 0.07)):
            r = 0.055 - 0.015 * row
            curtain.append(lp.cone(f"IC_{k}_{row}", "caveIce", r, 0.0, ln - row * 0.35, sides=5,
                                   loc=(x + row * 0.04, y, 2.27), rot=(math.pi, 0, 0)))
    asset(lp.join("Icicle_Curtain", curtain))

    # A jagged arch of rock round the mouth (the opening 1 m wide, 2.3 m high), facing -y.
    arch = []
    for side in (-1, 1):
        for k in range(4):
            arch.append(lp.ico(f"CA_{side}_{k}", "caveRock" if k % 2 else "caveRockLight", 0.34,
                               1, loc=(side * 0.78, 0.0, 0.3 + k * 0.62),
                               scale=(0.9, 0.85, 1.05), rng=rng, jit=0.07))
    for k in range(3):
        arch.append(lp.ico(f"CA_top{k}", "caveRock", 0.36, 1,
                           loc=(-0.5 + k * 0.5, 0.0, 2.62), scale=(1.0, 0.9, 0.75),
                           rng=rng, jit=0.06))
    arch.append(lp.ico("CA_snow", "snow", 0.4, 1, loc=(0, -0.05, 2.95), scale=(2.2, 1.0, 0.35),
                       rng=rng, jit=0.04))
    asset(lp.join("Cave_Arch", arch))

    # A rock lip over a ledge: it juts out towards -y from its back top edge (the origin).
    lip = [
        lp.ico("OL_rock", "caveRock", 0.45, 1, loc=(0, -0.25, -0.12), scale=(1.5, 0.9, 0.32),
               rng=rng, jit=0.05),
        lp.ico("OL_snow", "snow", 0.4, 1, loc=(0, -0.22, 0.0), scale=(1.5, 0.85, 0.22),
               rng=rng, jit=0.03),
    ]
    asset(lp.join("Overhang_Lip", lip))

    # The Kūčių table: plain wood under a white linen cloth that hangs over its edges.
    table = [lp.box("KT_top", "wood", (1.3, 0.7, 0.05), loc=(0, 0, 0.68))]
    for sx in (-1, 1):
        for sy in (-1, 1):
            table.append(lp.box(f"KT_leg{sx}{sy}", "woodDark", (0.07, 0.07, 0.68),
                                loc=(sx * 0.56, sy * 0.26, 0)))
    table.append(lp.box("KT_cloth", "linen", (1.36, 0.76, 0.02), loc=(0, 0, 0.73)))
    for sy in (-1, 1):
        table.append(lp.box(f"KT_hang{sy}", "linen", (1.36, 0.02, 0.2),
                            loc=(0, sy * 0.38, 0.55)))
    for sx in (-1, 1):
        table.append(lp.box(f"KT_hangx{sx}", "linen", (0.02, 0.74, 0.2),
                            loc=(sx * 0.68, 0, 0.55)))
    table.append(lp.box("KT_band", "berry", (1.37, 0.03, 0.035), loc=(0, -0.385, 0.6)))
    asset(lp.join("Kucios_Table", table))

    stool = [lp.cone("ST_seat", "woodLight", 0.2, 0.19, 0.06, sides=8, loc=(0, 0, 0.4))]
    for k in range(3):
        a = k / 3 * math.tau
        stool.append(lp.cone(f"ST_leg{k}", "woodDark", 0.025, 0.02, 0.42, sides=5,
                             loc=(math.cos(a) * 0.12, math.sin(a) * 0.12, 0),
                             rot=(math.sin(a) * 0.15, -math.cos(a) * 0.15, 0)))
    asset(lp.join("Grinch_Stool", stool))

    bowl = [lp.lathe("KB_bowl", "woodLight", [(0.05, 0), (0.12, 0.03), (0.14, 0.09),
                                              (0.125, 0.1), (0.1, 0.04)], sides=10, cap=True)]
    for k in range(9):
        a = k * 2.4
        r = 0.03 + 0.07 * ((k * 37) % 10) / 10
        bowl.append(lp.ico(f"KB_k{k}", "bronze" if k % 2 else "woodLight", 0.022, 1,
                           loc=(math.cos(a) * r, math.sin(a) * r, 0.085 + 0.01 * (k % 3))))
    asset(lp.join("Kucios_Bowl", bowl))

    candle = [
        lp.lathe("KC_holder", "brass", [(0.06, 0), (0.06, 0.012), (0.025, 0.02), (0.03, 0.05),
                                        (0.022, 0.05)], sides=8),
        lp.cone("KC_wax", "wax", 0.022, 0.02, 0.2, sides=8, loc=(0, 0, 0.04)),
        lp.cone("KC_wick", "coal", 0.004, 0.003, 0.02, sides=4, loc=(0, 0, 0.24)),
    ]
    cbase = lp.join("Kucios_Candle", candle)
    cflame = lp.join("Kucios_Candle_Flame", [
        lp.cone("KCF", "flame_glow", 0.016, 0.0, 0.06, sides=5, loc=(0, 0, 0.25)),
    ])
    lp.parent(cflame, cbase)
    asset(cbase)

    hay = [lp.ico("KH_mound", "straw", 0.16, 1, loc=(0, 0, 0.02), scale=(1.3, 1.0, 0.35),
                  rng=rng, jit=0.02)]
    for k in range(10):
        a = rng.uniform(0, math.pi)
        hay.append(lp.box(f"KH_s{k}", "reed" if k % 3 else "straw", (0.32, 0.012, 0.012),
                          loc=(rng.uniform(-0.08, 0.08), rng.uniform(-0.06, 0.06),
                               0.05 + 0.012 * k), rot=(0, 0, a)))
    asset(lp.join("Kucios_Hay", hay))

    # The crooked little spruce: tiers leaning one way, then the other, on a bent trunk.
    spruce = [lp.cone("CS_trunk", "woodDark", 0.06, 0.035, 0.4, sides=6, rot=(0, 0.12, 0))]
    tiers = ((0.32, 0.4, 0.25, 0.05, 0.0), (0.27, 0.36, 0.5, -0.06, 0.04),
             (0.21, 0.32, 0.76, 0.06, 0.06), (0.14, 0.28, 1.0, 0.0, 0.1))
    for k, (r, h, z, tx, x) in enumerate(tiers):
        spruce.append(lp.cone(f"CS_t{k}", "pineDark" if k % 2 else "pine", r, 0.02, h, sides=7,
                              loc=(x, 0.0, z), rot=(0, tx * 3, 0), rng=rng, jit=0.03))
        spruce.append(lp.ico(f"CS_snow{k}", "snow", r * 0.45, 1,
                             loc=(x + 0.03, 0.02, z + h * 0.55), scale=(1.4, 1.2, 0.35),
                             rng=rng, jit=0.01))
    spruce.append(lp.cone("CS_tip", "pine", 0.05, 0.0, 0.18, sides=5, loc=(0.12, 0, 1.25),
                          rot=(0, 0.7, 0)))
    asset(lp.join("Crooked_Spruce", spruce))

    # A šiaudinukas: an octahedron of straw rods with a thread to hang it by.
    s = 0.13
    tips = [(0, 0, 0), (0, 0, 2 * s)]
    ring = [(s, 0, s), (0, s, s), (-s, 0, s), (0, -s, s)]
    rods = []
    for k, q in enumerate(ring):
        for t, tip in enumerate(tips):
            rods.append(stick(f"SO_{k}_{t}", "straw", tip, q))
        rods.append(stick(f"SO_r{k}", "straw", q, ring[(k + 1) % 4]))
    rods.append(stick("SO_thread", "berry", (0, 0, 2 * s), (0, 0, 2 * s + 0.08), r=0.005))
    rods.append(lp.ico("SO_bead", "berry", 0.018, 1, loc=(0, 0, s)))
    asset(lp.join("Straw_Ornament", rods))

    # A slab of snow that slid off a ledge: it blocks a ramp's foot for a moment.
    asset(lp.join("Snow_Slab", [
        lp.ico("SS_a", "snow", 0.5, 1, loc=(0, 0, 0.18), scale=(1.15, 0.95, 0.55), rng=rng,
               jit=0.08),
        lp.ico("SS_b", "snowAlt", 0.3, 1, loc=(0.25, -0.15, 0.36), scale=(1.0, 0.9, 0.6),
               rng=rng, jit=0.05),
        lp.ico("SS_ice", "caveIce", 0.16, 1, loc=(-0.3, 0.2, 0.32), rng=rng, jit=0.04),
    ]))


def spire(name, material, r, h, sides, loc, tilt, rng, snow=0.0):
    """A jagged spire of rock: a cone, its verts shaken, an optional snow cap over its top."""
    parts = [lp.cone(name, material, r, r * 0.08, h, sides=sides, loc=loc, rot=tilt, rng=rng,
                     jit=r * 0.18)]
    if snow > 0:
        # The cap starts lower and wider than the rock under it: it never shares its faces.
        z0 = h * (1 - snow)
        parts.append(lp.cone(f"{name}_snow", "snow", r * snow * 1.18 + 0.03, 0.0, h * snow + 0.06,
                             sides=sides, loc=(loc[0], loc[1], loc[2] + z0), rot=tilt))
    return parts


def mountain_props():
    """Globe 4, the Ice Mountain: its summit, crags, the torches on the way up, the hall."""
    rng = lp.rng_for("mountain")

    # The summit's crown: tall jagged spires of dark rock, snow on their tops. It stands on the
    # summit's rock (origin on the ground at its middle, about 5 m across, up to 4.6 m high).
    crown = []
    spires_def = ((0.0, 0.0, 4.6, 1.15, 0.0, 0.0), (1.3, 0.5, 3.1, 0.85, 0.0, 0.18),
                  (-1.2, 0.7, 3.4, 0.9, -0.12, -0.15), (0.4, -1.3, 2.7, 0.8, 0.2, 0.05),
                  (-0.6, -1.0, 2.2, 0.7, 0.16, -0.2), (1.6, -0.8, 1.8, 0.6, 0.1, 0.25),
                  (-1.9, -0.4, 1.6, 0.55, -0.05, -0.3))
    for k, (x, y, h, r, tx, ty) in enumerate(spires_def):
        mat = "stone" if k % 2 == 0 else "rockColdLight"
        crown += spire(f"SC_{k}", mat, r, h, 6, (x, y, -0.6), (tx, ty, 0), rng,
                       snow=0.42 if k < 5 else 0.3)
    asset(lp.join("Summit_Crown", crown))

    # Crags: boulders of the mountain with snow on their backs (instanced over its rock).
    for name, (r, sx, sy, sz) in (("Crag_A", (0.55, 1.3, 1.0, 1.1)),
                                  ("Crag_B", (0.45, 1.0, 0.9, 1.6)),
                                  ("Crag_C", (0.6, 1.6, 1.2, 0.7))):
        rock = lp.ico(f"{name}_rock", "stone" if name != "Crag_B" else "rockColdLight", r, 1,
                      loc=(0, 0, r * sz * 0.55), scale=(sx, sy, sz), rng=rng, jit=r * 0.25)
        cap = lp.ico(f"{name}_cap", "snow", r * 0.75, 1, loc=(0.04, 0.02, r * sz * 1.05),
                     scale=(sx * 1.05, sy * 1.0, 0.32), rng=rng, jit=0.03)
        asset(lp.join(name, [rock, cap]))

    # A torch on the cliff: an iron plate on the rock (the origin), an arm out towards -y and a
    # basket of resinous wood; the flame shows once the carried ember has lit it.
    torch = [
        lp.box("WT_plate", "iron", (0.14, 0.04, 0.3), loc=(0, -0.02, -0.15)),
        lp.box("WT_arm", "iron", (0.035, 0.26, 0.035), loc=(0, -0.15, -0.02)),
        lp.lathe("WT_basket", "iron", [(0.03, 0.0), (0.08, 0.1), (0.09, 0.13)], sides=6,
                 cap=False, loc=(0, -0.28, 0.0)),
        lp.cone("WT_wood", "woodDark", 0.07, 0.05, 0.12, sides=6, loc=(0, -0.28, 0.03)),
        lp.ico("WT_snow", "snow", 0.06, 1, loc=(0, -0.03, 0.02), scale=(1.4, 1.0, 0.45)),
    ]
    tbase = lp.join("Wall_Torch", torch)
    tflame = lp.join("Wall_Torch_Flame", [
        lp.cone("WTF_a", "flame_glow", 0.07, 0.0, 0.26, sides=6, loc=(0, -0.28, 0.14)),
        lp.cone("WTF_b", "warm_glow", 0.04, 0.0, 0.17, sides=5, loc=(0.02, -0.27, 0.15)),
    ])
    lp.parent(tflame, tbase)
    asset(tbase)

    # The hall: clusters of ice crystals glowing green-blue in the dark, stalagmites, the
    # Grinch's bed of straw under a patched blanket and his old trunk full of yellowed letters.
    crystals = []
    for k, (x, y, h, r, tx, ty) in enumerate(((0, 0, 0.75, 0.09, 0, 0),
                                              (0.12, 0.05, 0.5, 0.07, 0.35, 0.1),
                                              (-0.1, 0.08, 0.55, 0.07, -0.3, 0.2),
                                              (0.03, -0.12, 0.42, 0.06, 0.1, -0.4),
                                              (-0.14, -0.06, 0.3, 0.05, -0.2, -0.3))):
        crystals.append(lp.cone(f"IC_c{k}", "caveIce_glow", r, 0.0, h, sides=6, loc=(x, y, -0.05),
                                rot=(ty, tx, 0)))
    crystals.append(lp.ico("IC_base", "caveRock", 0.2, 1, loc=(0, 0, 0.0), scale=(1.2, 1.1, 0.4),
                           rng=rng, jit=0.03))
    asset(lp.join("Ice_Crystals", crystals))

    stal = []
    for k, (x, y, h, r) in enumerate(((0, 0, 1.1, 0.22), (0.25, 0.12, 0.6, 0.14),
                                      (-0.2, 0.15, 0.45, 0.12))):
        stal += spire(f"SG_{k}", "caveRockLight" if k else "stone", r, h, 6, (x, y, -0.05),
                      (0, 0, 0), rng)
    asset(lp.join("Stalagmite", stal))

    bed = [
        lp.box("GB_frame", "woodDark", (1.0, 1.7, 0.18), loc=(0, 0, 0)),
        lp.ico("GB_straw", "straw", 0.5, 1, loc=(0, 0, 0.18), scale=(0.95, 1.65, 0.28),
               rng=rng, jit=0.04),
        lp.box("GB_blanket", "grinchDark", (0.98, 1.0, 0.06), loc=(0, -0.3, 0.36),
               rot=(0.04, 0, 0)),
        lp.box("GB_patch1", "berryDark", (0.24, 0.2, 0.03), loc=(0.2, -0.4, 0.405),
               rot=(0.04, 0, 0.2)),
        lp.box("GB_patch2", "straw", (0.18, 0.16, 0.03), loc=(-0.25, -0.15, 0.4),
               rot=(0.04, 0, -0.3)),
        lp.ico("GB_pillow", "linen", 0.22, 1, loc=(0, 0.55, 0.34), scale=(1.4, 0.8, 0.45),
               rng=rng, jit=0.02),
    ]
    asset(lp.join("Grinch_Bed", bed))

    trunk = [
        lp.box("GT_box", "wood", (0.8, 0.5, 0.42), loc=(0, 0, 0)),
        lp.box("GT_band1", "iron", (0.82, 0.52, 0.04), loc=(0, 0, 0.1)),
        lp.box("GT_band2", "iron", (0.82, 0.52, 0.04), loc=(0, 0, 0.32)),
        # The lid stands open against the wall behind.
        lp.box("GT_lid", "woodDark", (0.82, 0.06, 0.5), loc=(0, 0.28, 0.42), rot=(-0.35, 0, 0)),
        lp.box("GT_lock", "brass", (0.08, 0.03, 0.1), loc=(0, -0.265, 0.3)),
    ]
    for k in range(7):
        # Letters stacked and spilling over the edge, all yellowed, never answered.
        trunk.append(lp.box(f"GT_letter{k}", "paper", (0.24, 0.17, 0.012),
                            loc=(-0.25 + 0.08 * k, -0.08 + 0.03 * (k % 3), 0.43 + 0.012 * k),
                            rot=(0.1 * (k % 2), 0.05, rng.uniform(-0.6, 0.6))))
    trunk.append(lp.box("GT_letter_out", "paper", (0.24, 0.17, 0.012), loc=(0.2, -0.45, 0.0),
                        rot=(0, 0, 0.5)))
    asset(lp.join("Grinch_Trunk", trunk))


def skirt(name, material, r, h, z, points, rng, droop=0.0, thick=True):
    """A tier of a spruce: a cone whose hem runs out in branch tips."""
    bm = bmesh.new()
    apex = bm.verts.new((0, 0, z + h))
    hem = []
    for i in range(points * 2):
        a = i / (points * 2) * math.tau
        tip = i % 2 == 0
        rr = r * (rng.uniform(0.95, 1.05) if tip else 0.74)
        hem.append(bm.verts.new((math.cos(a) * rr, math.sin(a) * rr, z - (droop if tip else 0))))
    under = bm.verts.new((0, 0, z + h * 0.12))
    n = len(hem)
    for i in range(n):
        bm.faces.new((hem[i], hem[(i + 1) % n], apex))
        if thick:
            bm.faces.new((hem[(i + 1) % n], hem[i], under))
    ob = lp.new_object(name, bm, material)
    return ob


def symbol(kind, s):
    """Outline (x, z) of a treetop symbol about its centre; s is half its height."""
    if kind == "Star":
        return [(math.cos(math.pi / 2 + i * math.pi / 5) * s * (1 if i % 2 == 0 else 0.45),
                 math.sin(math.pi / 2 + i * math.pi / 5) * s * (1 if i % 2 == 0 else 0.45))
                for i in range(10)]
    if kind == "Heart":
        pts = []
        for i in range(20):
            t = i / 20 * math.tau
            x = 16 * math.sin(t) ** 3
            z = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
            pts.append((x / 16 * s, (z + 2.5) / 15 * s))
        return pts
    if kind == "Moon":
        outer = [(math.cos(a) * s, math.sin(a) * s)
                 for a in (math.radians(50 + k * 26) for k in range(11))]
        inner = [(s * 0.42 + math.cos(a) * s * 0.8, math.sin(a) * s * 0.8)
                 for a in (math.radians(285 - k * 23) for k in range(1, 9))]
        return outer + inner
    # Snowflake: six arms, each with a pair of side twigs, in one outline.
    pts = []
    for k in range(6):
        a = math.pi / 2 - k * math.pi / 3
        for along, side in ((0.18, 0.1), (0.46, 0.1), (0.62, 0.32), (0.78, 0.24), (0.68, 0.1),
                            (1.0, 0.1), (1.0, -0.1), (0.68, -0.1), (0.78, -0.24), (0.62, -0.32),
                            (0.46, -0.1)):
            x = math.cos(a) * along - math.sin(a) * side
            z = math.sin(a) * along + math.cos(a) * side
            pts.append((x * s, z * s))
    return pts


def charm_fir(kind, glass, rng):
    name = f"Charm_Fir_{kind}"
    tiers = [(0.8, 0.86, 0.24), (0.64, 0.8, 0.66), (0.47, 0.72, 1.08), (0.29, 0.5, 1.48)]
    parts = [lp.cone(f"{name}_trunk", "woodDark", 0.13, 0.1, 0.4, sides=6)]
    for k, (r, h, z) in enumerate(tiers):
        parts.append(skirt(f"{name}_t{k}", "pine" if k % 2 else "pineDark", r, h, z, 8, rng,
                           droop=0.07))
        # Snow on the upper part of the tier, its hem in tongues between the branch tips.
        parts.append(skirt(f"{name}_s{k}", "snow", r * 0.78, h * 0.64, z + h * 0.39, 8, rng,
                           droop=0.05))

    def surface(z):
        return max([r * (1 - (z - z0) / h) for r, h, z0 in tiers if z0 <= z <= z0 + h] + [0.05])

    # The garland winds round from the lowest branches up to the tip.
    turns, steps = 4.2, 58
    path = []
    for k in range(steps + 1):
        t = k / steps
        z = 0.3 + 1.4 * t
        a = t * turns * math.tau
        r = surface(z) + 0.035
        path.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
    for k in range(steps):
        parts.append(stick(f"{name}_wire{k}", "coal", path[k], path[k + 1], 0.012))
    bulbs = []
    for k in range(1, steps, 2):
        p = path[k]
        out = Vector((p.x, p.y, 0)).normalized()
        at = p + out * 0.05
        parts.append(lp.cone(f"{name}_cap{k}", "gold", 0.03, 0.026, 0.05, sides=5,
                             loc=(at.x, at.y, at.z + 0.03)))
        bulbs.append(lp.uvsphere(f"{name}_bulb{k}", glass, 0.062, 6, 4,
                                 loc=(at.x, at.y, at.z - 0.035), scale=(1, 1, 1.35)))
    # Baubles hang from the branch tips of the three lower tiers.
    for k in range(9):
        r, _, z = tiers[k % 3]
        a = (k * 3 % 8) * math.tau / 8
        parts.append(lp.uvsphere(f"{name}_bauble{k}", "silver" if k % 2 else "bronze", 0.07, 7, 5,
                                 loc=(math.cos(a) * r * 0.95, math.sin(a) * r * 0.95, z - 0.1)))
    body = lp.join(name, parts)
    glass_ob = lp.join(f"{name}_Bulbs", bulbs)
    lp.parent(glass_ob, body)
    top_z = 2.2
    top = lp.prism(f"{name}_Top", glass, symbol(kind, 0.27), 0.12, loc=(0, -0.02, top_z))
    lp.parent(top, body)
    rim = lp.prism(f"{name}_Rim", "coal", [(x * 1.2, z * 1.2) for x, z in symbol(kind, 0.27)],
                   0.06, loc=(0, 0.03, top_z))
    lp.parent(rim, body)
    return asset(body)


def bent_branch(name, points, r, rng, snow=True):
    """A thick thorny branch along `points`, thinning towards its end, with snow lying on it."""
    parts = []
    for k in range(len(points) - 1):
        a, b = Vector(points[k]), Vector(points[k + 1])
        rr = r * (1 - 0.55 * k / max(1, len(points) - 1))
        parts.append(stick(f"{name}_{k}", "woodDark" if k % 2 else "wood", a, b, rr))
        parts.append(lp.ico(f"{name}_k{k}", "woodDark", rr * 1.12, 1, loc=b))
        mid = (a + b) / 2
        side = Vector((rng.uniform(-1, 1), -1, rng.uniform(-0.3, 0.8))).normalized()
        parts.append(stick(f"{name}_th{k}", "woodDark", mid, mid + side * (rr + 0.1), rr * 0.3))
        if snow and abs((b - a).normalized().z) < 0.85:
            parts.append(lp.ico(f"{name}_sn{k}", "snow", 1, 1,
                                loc=mid + Vector((0, 0, rr * 0.75)),
                                scale=((b - a).length * 0.42, rr * 1.15, rr * 0.7)))
    return parts


def charm_props():
    rng = lp.rng_for("charm")
    for kind, glass in (("Heart", "charmRed"), ("Star", "charmGold"),
                        ("Snowflake", "charmBlue"), ("Moon", "charmViolet")):
        charm_fir(kind, glass, rng)

    gate = []
    # Branches from the side arch over to the middle and down again, woven at three depths.
    weave = [
        ((1.95, 0.05, 0), (1.8, 0.02, 0.7), (1.35, 0.0, 1.35), (0.7, -0.02, 1.72), (0.02, 0, 1.8)),
        ((1.7, -0.12, 0), (1.3, -0.14, 0.55), (0.75, -0.1, 0.95), (0.05, -0.12, 1.45)),
        ((1.2, 0.12, 0), (1.35, 0.14, 0.6), (0.95, 0.12, 1.2), (0.4, 0.1, 1.5), (0.0, 0.1, 1.3)),
        ((0.75, -0.02, 0), (0.55, -0.05, 0.5), (0.85, -0.04, 1.0), (1.25, 0.0, 1.6)),
        ((0.25, 0.08, 0), (0.45, 0.06, 0.45), (0.2, 0.05, 0.95), (0.55, 0.04, 1.55)),
        ((1.9, -0.05, 0.4), (1.25, -0.08, 0.28), (0.6, -0.1, 0.36), (0.02, -0.08, 0.25)),
        ((1.95, 0.08, 0.95), (1.3, 0.1, 0.85), (0.65, 0.1, 0.68), (0.02, 0.1, 0.75)),
    ]
    for k, pts in enumerate(weave):
        gate += bent_branch(f"CG_{k}", pts, 0.085 if k < 2 else 0.065, rng)
    for k, (x, z) in enumerate(((1.75, 0.95), (1.2, 1.55), (0.5, 1.75), (1.5, 0.35), (0.9, 0.62))):
        gate.append(skirt(f"CG_fir{k}", "pineDark", 0.2, 0.34, z, 5, rng, droop=0.04))
        lp.transform_object(gate[-1], (x, -0.12, 0))
    body = lp.join("Charm_Gate", gate)
    threads = []
    for k in range(3):
        last = None
        for i in range(9):
            t = i / 8
            p = Vector((0.03 + 1.8 * t, -0.2 - 0.05 * math.cos(i * 2.1 + k),
                        0.35 + k * 0.45 + 0.17 * math.sin(i * 1.3 + k * 2)))
            if last:
                threads.append(stick(f"CG_m{k}{i}", "charmGreen_glow", last, p, 0.02))
            last = p
    magic = lp.join("Charm_Gate_Magic", threads)
    lp.parent(magic, body)
    asset(body)

    # The padlock stands out in front of the branches; its origin is its middle.
    lock = lp.join("Charm_Lock", [
        lp.prism("CL_body", "brass", [(-0.4, -0.38), (0.4, -0.38), (0.46, -0.28), (0.46, 0.2),
                                      (0.36, 0.3), (-0.36, 0.3), (-0.46, 0.2), (-0.46, -0.28)],
                 0.24),
        lp.prism("CL_face", "gold", [(-0.31, -0.29), (0.31, -0.29), (0.36, -0.2), (0.36, 0.13),
                                     (0.28, 0.21), (-0.28, 0.21), (-0.36, 0.13), (-0.36, -0.2)],
                 0.06, loc=(0, -0.12, 0)),
        lp.cone("CL_hole", "coal", 0.07, 0.07, 0.05, sides=8, loc=(0, -0.13, -0.13),
                rot=(math.pi / 2, 0, 0)),
        lp.box("CL_slot", "coal", (0.05, 0.05, 0.13), loc=(0, -0.156, -0.27)),
        *[stick(f"CL_sh{k}", "iron",
                (math.cos(a) * 0.27, 0, 0.34 + math.sin(a) * 0.27),
                (math.cos(b) * 0.27, 0, 0.34 + math.sin(b) * 0.27), 0.06)
          for k, (a, b) in enumerate([(j * math.pi / 6, (j + 1) * math.pi / 6)
                                      for j in range(6)])],
        lp.ico("CL_snow", "snow", 1, 1, loc=(0, 0, 0.62), scale=(0.2, 0.1, 0.06)),
    ])
    for k, (x, z) in enumerate(((-0.21, 0.06), (0.0, 0.11), (0.21, 0.06))):
        gem = lp.ico(f"Charm_Lock_Crystal_{k + 1}", "caveIce", 0.1, 0, loc=(x, -0.17, z),
                     scale=(0.85, 0.7, 1.2))
        lp.parent(gem, lock)
    asset(lock)


def tuft(name, material, base, direction, length, r, sides=4):
    """A lock of fur: a cone from `base` along `direction`."""
    rot = Vector((0, 0, 1)).rotation_difference(Vector(direction).normalized()).to_euler()
    return lp.cone(name, material, r, 0.0, length, sides=sides, loc=base, rot=tuple(rot))


def cape(name, material, profile, opening, sides, rng):
    """
    A ragged cloak: `profile` is [(radius, z, y shift), ...] from the neck to the hem, open towards
    -y by `opening` radians on each side, closed 2 cm thick so it has an inside.
    """
    bm = bmesh.new()
    walls = []
    for thick in (0.0, 0.02):
        rows = []
        for k, (r, z, shift) in enumerate(profile):
            row = []
            for i in range(sides + 1):
                a = -math.pi / 2 + opening + (math.tau - 2 * opening) * i / sides
                fold = 1.0 + (0.05 if i % 2 else -0.04) * k / len(profile)
                hem = (0.13 * (i % 2) + rng.uniform(0, 0.06)) if k == len(profile) - 1 else 0
                if thick:
                    hem = rows_z[k][i]
                row.append((math.cos(a) * (r * fold - thick), math.sin(a) * (r * fold - thick) + shift, z + hem))
            rows.append(row)
        if not thick:
            rows_z = [[v[2] - profile[k][1] for v in row] for k, row in enumerate(rows)]
        walls.append([[bm.verts.new(v) for v in row] for row in rows])
    outer, inner = walls
    for wall in walls:
        for u, v in zip(wall, wall[1:]):
            for i in range(sides):
                bm.faces.new((u[i], u[i + 1], v[i + 1], v[i]))
    for i in range(sides):
        for row in (0, -1):
            bm.faces.new((outer[row][i], outer[row][i + 1], inner[row][i + 1], inner[row][i]))
    for k in range(len(profile) - 1):
        for i in (0, -1):
            bm.faces.new((outer[k][i], outer[k + 1][i], inner[k + 1][i], inner[k][i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return lp.new_object(name, bm, material)


def grinch_body(name, sitting):
    """
    The grown Grinch without his head and arms (docs/ISTORIJA.md K14), our own design: a stooped,
    shaggy old creature in a patched cloak, with the scarf he had as a child, darned and faded.
    Origin on the floor, front -y; the neck is at (0, -0.1, hip + 0.8).
    """
    rng = lp.rng_for(name)
    hip = 0.46 if sitting else 0.55
    neck = hip + 0.8
    parts = [
        lp.lathe(f"{name}_torso", "grinch", [(0.13, hip - 0.1), (0.21, hip), (0.235, hip + 0.18),
                                             (0.22, hip + 0.42), (0.18, hip + 0.62), (0.09, hip + 0.78)],
                 sides=10, rot=(0.05, 0, 0)),
        lp.ico(f"{name}_belly", "grinchLight", 0.19, 2, loc=(0, -0.075, hip + 0.2), scale=(0.85, 0.95, 1.35)),
        cape(f"{name}_cape", "grinchCloak",
             [(0.13, neck + 0.03, -0.07), (0.27, neck - 0.09, -0.03), (0.33, neck - 0.3, 0.0),
              (0.38, hip + 0.1, 0.03), (0.44, 0.12 if sitting else 0.2, 0.06)], 0.75, 18, rng),
        lp.torus(f"{name}_scarf", "berryDark", 0.13, 0.055, seg=11, sides=5, loc=(0, -0.09, neck - 0.01),
                 rot=(0.2, 0, 0)),
        # The ends: over his chest, and down his back as the child wore it.
        lp.box(f"{name}_scarf_front", "berryDark", (0.1, 0.035, 0.36), loc=(0.09, -0.315, neck - 0.42),
               rot=(-0.24, 0.08, 0)),
        lp.box(f"{name}_scarf_back", "berryDark", (0.11, 0.035, 0.52), loc=(0.1, 0.4, neck - 0.58),
               rot=(0.36, 0.1, 0)),
    ]
    # Darned: a patch, and big stitches in straw-coloured wool.
    for k, (up, w, h) in enumerate(((0.12, 0.055, 0.05), (0.04, 0.07, 0.014), (0.24, 0.07, 0.014), (0.27, 0.07, 0.014))):
        parts.append(lp.box(f"{name}_darn{k}", "straw", (w, 0.02, h),
                            loc=(0.09 + up * 0.08, -0.337 + up * 0.24, neck - 0.42 + up), rot=(-0.24, 0.08, 0)))
    for k, (a, z, material) in enumerate(((0.5, hip + 0.1, "berryDark"), (2.3, hip - 0.05, "woodDark"),
                                          (1.75, hip + 0.35, "grinchDark"))):
        r = 0.375 - 0.1 * max(0, z - hip - 0.1)
        parts.append(lp.box(f"{name}_patch{k}", material, (0.13, 0.03, 0.12),
                            loc=(math.cos(a) * r, math.sin(a) * r + 0.02, z), rot=(0.1, 0, a - math.pi / 2)))
    for k in range(15):
        # Shaggy fur down the open front, lying on the chest.
        a = -math.pi / 2 + (((k * 7) % 15) / 14 - 0.5) * 1.7
        z = hip + 0.62 - 0.036 * k
        r = 0.15 + 0.07 * min(1, (hip + 0.68 - z) / 0.25)
        parts.append(tuft(f"{name}_fur{k}", "grinchDark" if k % 3 == 0 else "grinch",
                          (math.cos(a) * r, math.sin(a) * r - 0.03, z),
                          (math.cos(a) * 0.22, math.sin(a) * 0.22, -1), 0.13, 0.05, 5))
    for side in (-1, 1):
        x = side * 0.13
        if sitting:
            knee, foot = (x, -0.4, hip + 0.02), (x * 1.1, -0.44, 0.05)
        else:
            knee, foot = (x, -0.05, 0.3), (x * 1.1, -0.02, 0.05)
        parts.append(stick(f"{name}_thigh{side}", "grinch", (x, 0, hip + 0.02), knee, r=0.088))
        parts.append(stick(f"{name}_shin{side}", "grinch", knee, foot, r=0.062))
        parts.append(lp.ico(f"{name}_knee{side}", "grinch", 0.105, 1, loc=knee))
        for k in range(5):
            a = k / 5 * math.tau
            parts.append(tuft(f"{name}_shag{side}{k}", "grinchDark" if k % 2 else "grinch",
                              (foot[0] + math.cos(a) * 0.05, foot[1] + math.sin(a) * 0.05, 0.22),
                              (math.cos(a) * 0.4, math.sin(a) * 0.4, -1), 0.17, 0.045))
        parts.append(lp.ico(f"{name}_foot{side}", "grinch", 0.09, 1, loc=(foot[0], foot[1] - 0.1, 0.05),
                            scale=(0.9, 1.9, 0.6)))
        for c in (-1, 0, 1):
            parts.append(tuft(f"{name}_toe{side}{c}", "coal", (foot[0] + c * 0.045, foot[1] - 0.24, 0.04),
                              (c * 0.15, -1, -0.15), 0.075, 0.02))
    return asset(lp.join(name, parts))


def grinch_head():
    """
    His head, origin at the neck. The ears and the cowlick are the child's (K14); the brows and the
    beard have gone grey. The game moves the lids, brows, ears, gaze and the two halves of the
    mouth (src/room/grinchFigure.ts); the eyes' centres are at (+-0.068, -0.125, 0.215).
    """
    rng = lp.rng_for("grinch_head")
    ex, ey, ez = 0.068, -0.125, 0.215
    head = [
        lp.ico("GH_skull", "grinch", 0.175, 2, loc=(0, 0, 0.2), scale=(1.0, 0.98, 1.05), rng=rng, jit=0.007),
        lp.ico("GH_jaw", "grinch", 0.13, 2, loc=(0, -0.055, 0.09), scale=(1.15, 0.95, 0.75), rng=rng, jit=0.006),
        lp.ico("GH_muzzle", "grinchLight", 0.1, 2, loc=(0, -0.115, 0.1), scale=(1.12, 0.72, 0.68)),
        # A long nose that has begun to hang.
        tuft("GH_bridge", "grinch", (0, -0.12, 0.235), (0, -0.8, -0.55), 0.12, 0.05, 6),
        lp.ico("GH_nose", "grinchDark", 0.046, 2, loc=(0, -0.222, 0.155), scale=(1.0, 0.95, 1.2)),
    ]
    for side in (-1, 1):
        head.append(lp.uvsphere(f"GH_ball{side}", "linen", 0.044, 10, 8, loc=(side * ex, ey, ez)))
        # Heavy skin under the eye.
        head.append(lp.ico(f"GH_bag{side}", "grinchDark", 0.036, 1, loc=(side * ex, ey - 0.018, ez - 0.043),
                           scale=(1.15, 0.7, 0.42)))
        for k, (y, z, dx, dz) in enumerate(((-0.02, 0.17, 0.42, -1), (-0.055, 0.13, 0.36, -1), (0.01, 0.11, 0.3, -1),
                                             (-0.085, 0.095, 0.28, -1))):
            head.append(tuft(f"GH_cheek{side}{k}", "grinch" if k % 2 else "grinchDark",
                             (side * 0.135, y, z), (side * dx, 0.05, dz), 0.115, 0.05, 5))
    # A short beard, one mass under the chin: separate locks look like teeth.
    head.append(lp.ico("GH_beard", "grinchFrost", 0.1, 2, loc=(0, -0.095, 0.015), scale=(1.12, 0.66, 0.72),
                       rng=rng, jit=0.007))
    for k, (x, l) in enumerate(((-0.05, 0.09), (0.0, 0.13), (0.05, 0.09))):
        head.append(tuft(f"GH_lock{k}", "grinchFrost", (x, -0.105, -0.005), (-x, -0.15, -1), l, 0.062, 6))
    # The child's cowlick, a little thinner.
    for k, (x, y, z, h, dx, dy) in enumerate(((0, 0.0, 0.36, 0.15, 0.1, 0.35), (0.035, 0.02, 0.35, 0.12, 0.5, 0.6),
                                             (-0.035, 0.03, 0.35, 0.11, -0.5, 0.7), (0.0, 0.12, 0.29, 0.12, 0.1, 1.2),
                                             (0.07, 0.11, 0.24, 0.12, 0.4, 1.4), (-0.07, 0.11, 0.22, 0.12, -0.4, 1.4))):
        head.append(tuft(f"GH_cowlick{k}", "grinchDark" if k % 2 else "grinch", (x, y, z), (dx, dy, 1), h, 0.036))
    head = lp.join("Grinch_Head", head)

    def part(name, *meshes):
        lp.parent(lp.join(name, list(meshes)), head)

    part("Grinch_Gaze", *[ob for side in (-1, 1) for ob in (
        lp.ico(f"GG_pupil{side}", "coal", 0.0125, 1, loc=(side * ex, ey - 0.0425, ez), scale=(1, 0.5, 1.15)),
        lp.uvsphere(f"GG_glint{side}", "snow", 0.0045, 6, 4, loc=(side * ex + 0.007, ey - 0.0445, ez + 0.008)))])
    part("Grinch_Eyes", *[lp.ico(f"GG_iris{side}", "grinchEye_glow", 0.0245, 2, loc=(side * ex, ey - 0.0275, ez),
                                 scale=(1, 0.72, 1)) for side in (-1, 1)])
    for side, tag in ((-1, "R"), (1, "L")):
        dome = [(0.0495 * math.cos(a), 0.0495 * math.sin(a)) for a in (0, 0.35, 0.7, 1.05, 1.35)] + [(0.0, 0.0495)]
        part(f"Grinch_Lid_{tag}", lp.lathe(f"GL_{tag}", "grinch", dome, sides=12, loc=(side * ex, ey, ez), cap=False))
        part(f"Grinch_Brow_{tag}",
             lp.ico(f"GB_{tag}", "grinchFrost", 0.03, 1, loc=(side * 0.072, -0.148, 0.292), scale=(1.7, 0.95, 0.62)),
             tuft(f"GB_{tag}1", "grinchFrost", (side * 0.1, -0.138, 0.292), (side, 0.8, -0.25), 0.07, 0.022),
             tuft(f"GB_{tag}2", "grinchFrost", (side * 0.09, -0.145, 0.298), (side, 0.6, 0.15), 0.05, 0.02))
        part(f"Grinch_Ear_{tag}", tuft(f"GE_{tag}", "grinchDark", (side * 0.125, 0.02, 0.27), (side * 0.75, 0.3, 0.75),
                                       0.21, 0.06))
        part(f"Grinch_Mouth_{tag}", lp.box(f"GM_{tag}", "coal", (0.056, 0.022, 0.011), loc=(side * 0.027, -0.181, 0.0775)))
    return asset(head)


def grinch_arm():
    """One arm in two pieces, each pointing up from its joint: the shoulder, and the elbow."""
    arm = [lp.lathe("GA_upper", "grinch", [(0.085, -0.03), (0.095, 0.08), (0.075, 0.24), (0.065, 0.4), (0.03, 0.44)], sides=8)]
    fore = [
        lp.lathe("GF_fore", "grinch", [(0.045, -0.04), (0.07, 0.0), (0.082, 0.14), (0.075, 0.26), (0.045, 0.36)], sides=8),
        lp.ico("GF_palm", "grinch", 0.066, 1, loc=(0, 0, 0.395), scale=(1.05, 0.58, 1.15)),
        stick("GF_thumb", "grinch", (-0.045, 0, 0.375), (-0.105, -0.02, 0.43), r=0.017),
        tuft("GF_thumb_claw", "coal", (-0.1, -0.018, 0.426), (-0.6, -0.25, 0.8), 0.045, 0.017),
    ]
    for k in range(6):
        a = k / 6 * math.tau
        c, s = math.cos(a), math.sin(a)
        arm.append(tuft(f"GA_fur{k}", "grinchDark" if k % 2 else "grinch", (c * 0.06, s * 0.06, 0.2 + 0.05 * (k % 3)),
                        (c * 0.16, s * 0.16, 1), 0.13, 0.042))
        fore.append(tuft(f"GF_fur{k}", "grinchDark" if k % 2 else "grinch", (c * 0.06, s * 0.06, 0.2 + 0.025 * (k % 3)),
                         (c * 0.12, s * 0.12, 1), 0.11, 0.042))
    for k, x in enumerate((-0.046, -0.015, 0.016, 0.047)):
        length = 0.11 if k in (1, 2) else 0.09
        mid = (x * 1.35, -0.006, 0.45 + length * 0.5)
        tip = (x * 1.6, -0.03, 0.45 + length)
        fore += [stick(f"GF_f{k}a", "grinch", (x, 0, 0.435), mid, r=0.0165), stick(f"GF_f{k}b", "grinch", mid, tip, r=0.0145),
                 tuft(f"GF_claw{k}", "coal", tip, (x * 2, -0.45, 1), 0.045, 0.015)]
    asset(lp.join("Grinch_Arm", arm))
    asset(lp.join("Grinch_Forearm", fore))


def hand_mesh(name, profile, sides=8):
    """Elliptical sections from wrist to fingertips; each colour starts at a shared edge."""
    bm = bmesh.new()
    materials = []
    previous = []
    for z, x, y, width, depth, colour in profile:
        ring = []
        for i in range(sides):
            angle = math.tau * i / sides
            ring.append(bm.verts.new((x + width * math.cos(angle), y + depth * math.sin(angle), z)))
        if colour not in materials:
            materials.append(colour)
        if previous:
            for i in range(sides):
                j = (i + 1) % sides
                face = bm.faces.new((previous[i], previous[j], ring[j], ring[i]))
                face.material_index = materials.index(colour)
        else:
            bm.faces.new(list(reversed(ring)))
        previous = ring
    bm.faces.new(previous).material_index = materials.index(colour)
    ob = lp.new_object(name, bm, materials[0])
    for material in materials[1:]:
        ob.data.materials.append(lp.mat(material))
    return ob


def grinch_hand():
    skin, fur, claw = "grinch", "grinchDark", "coal"
    # Continue past the window frame and the edge of the wide shake shot.
    arm = [
        (-4.60, -0.20, 1.45, 0.48, 0.42, skin),
        (-3.15, -0.15, 0.78, 0.46, 0.40, skin),
        (-2.45, -0.12, 0.47, 0.44, 0.38, skin),
        (-1.85, -0.09, 0.22, 0.41, 0.35, skin),
        (-1.32, -0.06, 0.07, 0.35, 0.30, skin),
        (-0.88, -0.03, 0.02, 0.29, 0.24, skin),
        (-0.55, -0.01, 0, 0.25, 0.20, skin),
    ]
    hand = hand_mesh("Grinch_Hand", arm + [
        (-0.39, 0, 0, 0.28, 0.19, skin),
        (-0.08, 0.03, 0, 0.44, 0.24, skin),
        (0.25, 0, 0, 0.51, 0.21, skin),
        (0.38, 0, 0, 0.46, 0.16, skin),
        (0.45, 0, 0, 0.33, 0.10, skin),
    ], sides=12)

    # Swept tufts break the outline even in the backlit window shot.
    tufts = []
    for row, (lower, upper) in enumerate(zip(arm, arm[1:])):
        z, x, y, w, d, _ = upper
        length = min(0.65, z - lower[0])
        slope = (lower[2] - y) / (z - lower[0])
        for i in range(6):
            angle = (i + 0.5 * (row % 2)) * math.tau / 6
            dx, dy = math.cos(angle), math.sin(angle)
            colour = fur if (i + row) % 3 == 0 else skin
            sweep = length * (0.85 + 0.12 * ((i + row) % 3))
            tufts.append(hand_mesh(f"GH_fur{row}_{i}", [
                (z - t * sweep, x + dx * (w + rim), y + dy * (d + rim) + slope * t * sweep,
                 radius, radius, colour)
                for t, rim, radius in [(1, 0.17, 0.005), (0.45, 0.015, 0.095), (0, -0.12, 0.10)]
            ], sides=5))
    for side in (-1, 1):
        for i, (z, x, reach) in enumerate([(0.03, 0.40, 0.21), (0.19, 0.43, 0.15)]):
            colour = skin
            tufts.append(hand_mesh(f"GH_tuft{side}_{i}", [
                (z - 0.28, side * (x + reach), 0.05, 0.005, 0.005, colour),
                (z - 0.12, side * (x + 0.04), 0.05, 0.066, 0.075, colour),
                (z + 0.03, side * (x - 0.05), 0.05, 0.09, 0.085, colour),
            ], sides=5))
    hand = lp.join("Grinch_Hand", [hand, *tufts])

    # Keep the hinge inside the palm even when the fingers close into a fist.
    for k, (x, z, length, spread, radius) in enumerate([
        (-0.35, 0.31, 0.91, -0.28, 0.092),
        (-0.13, 0.38, 1.14, -0.13, 0.108),
        (0.11, 0.39, 1.24, 0.07, 0.114),
        (0.35, 0.34, 1.08, 0.24, 0.106),
    ]):
        finger = hand_mesh(f"Finger_{k + 1}", [
            (t * length, spread * t, y * length, r * radius, r * radius, colour)
            for t, y, r, colour in [
                (0, 0, 1.08, skin),
                (0.13, 0.025, 1.16, skin),
                (0.39, 0.09, 0.82, skin),
                (0.47, 0.10, 0.99, skin),
                (0.55, 0.075, 0.89, skin),
                (0.77, -0.06, 0.73, skin),
                (0.84, -0.11, 0.67, skin),
                (0.96, -0.20, 0.43, claw),
                (1.04, -0.32, 0.05, claw),
            ]
        ])
        finger.location = (x, 0, z)
        lp.parent(finger, hand)
    thumb = hand_mesh("Thumb", [
        (-0.22, 0.25, -0.04, 0.12, 0.10, skin),
        (-0.06, 0.39, -0.10, 0.19, 0.15, skin),
        (0.09, 0.53, -0.16, 0.15, 0.13, skin),
        (0.23, 0.72, -0.22, 0.13, 0.11, skin),
        (0.32, 0.77, -0.25, 0.12, 0.11, skin),
        (0.50, 0.79, -0.32, 0.08, 0.08, skin),
        (0.61, 0.76, -0.38, 0.05, 0.05, claw),
        (0.69, 0.68, -0.45, 0.006, 0.006, claw),
    ])
    lp.parent(thumb, hand)
    return asset(hand)


def memory_props():
    """
    The memory cutscenes (docs/ISTORIJA.md "Kat-scenos"): the ledge of the Ice Mountain fifty years
    ago, the small green child sitting on it, and Santa at his window.
    """
    rng = lp.rng_for("memory")

    # The ledge juts out towards -y; the child sits at the origin on a flat stone at its edge.
    rock = [
        lp.lathe("ML_seat", "stoneLight", [(0.95, -1.5), (0.8, -0.6), (0.6, -0.08), (0.52, 0.0)],
                 sides=8, loc=(0, 0.3, 0)),
        lp.ico("ML_slab", "stone", 1.0, 2, loc=(0, 2.0, -1.0), scale=(2.6, 2.1, 0.95),
               rng=rng, jit=0.07),
        lp.ico("ML_under", "caveRockLight", 1.0, 2, loc=(-0.3, 2.6, -2.6), scale=(2.4, 2.1, 1.9),
               rng=rng, jit=0.12),
        lp.ico("ML_foot", "caveRock", 1.0, 1, loc=(0.2, 3.4, -5.0), scale=(3.1, 2.7, 2.7),
               rng=rng, jit=0.14),
        lp.ico("ML_snow", "snow", 1.0, 2, loc=(0, 2.2, -0.2), scale=(2.4, 1.75, 0.3),
               rng=rng, jit=0.03),
    ]
    asset(lp.join("Memory_Ledge", rock))

    # The child: the same green fur, dark ears and red scarf as the grown Grinch, but the scarf is
    # still new and far too long for him. Origin under the seat, front -y, legs over the edge.
    # He is only ever seen from behind (K14), so he has no face.
    parts = [
        lp.lathe("GC_body", "grinch", [(0.1, 0.0), (0.17, 0.05), (0.175, 0.16), (0.14, 0.3),
                                       (0.09, 0.4)], sides=9),
        lp.ico("GC_head", "grinch", 0.155, 2, loc=(0, -0.02, 0.53), scale=(1.0, 0.98, 1.02),
               rng=rng, jit=0.008),
        lp.torus("GC_scarf", "berry", 0.115, 0.042, seg=10, sides=5, loc=(0, 0, 0.385)),
        lp.box("GC_scarf_end", "berry", (0.085, 0.035, 0.36), loc=(0.07, 0.19, 0.03),
               rot=(0.12, 0.12, 0)),
        lp.box("GC_scarf_fringe", "berryDark", (0.11, 0.06, 0.04), loc=(0.07, 0.19, 0.01),
               rot=(0.12, 0.12, 0)),
    ]
    for side in (-1, 1):
        # Short ears swept up and back, as on the grown Grinch.
        parts.append(lp.cone(f"GC_ear{side}", "grinchDark", 0.042, 0.0, 0.13, sides=4,
                             loc=(side * 0.105, 0.02, 0.61), rot=(-0.5, side * 0.5, 0)))
        knee = (side * 0.1, -0.27, 0.08)
        parts.append(stick(f"GC_thigh{side}", "grinch", (side * 0.08, 0, 0.08), knee, r=0.05))
        parts.append(stick(f"GC_shin{side}", "grinch", knee, (side * 0.11, -0.31, -0.2), r=0.04))
        parts.append(lp.ico(f"GC_foot{side}", "grinch", 0.055, 1, loc=(side * 0.11, -0.35, -0.21),
                            scale=(0.9, 1.6, 0.7)))
    # Tufts of fur: a cowlick on the head and a few down the back.
    for k, (x, y, z, h, rx, ry) in enumerate(((0, 0.0, 0.66, 0.11, 0.35, 0.15),
                                             (0.03, 0.02, 0.65, 0.09, 0.6, 0.5),
                                             (-0.03, 0.03, 0.65, 0.08, 0.7, -0.5),
                                             (0.06, 0.13, 0.25, 0.09, 2.5, 0.2),
                                             (-0.07, 0.13, 0.2, 0.09, 2.5, -0.2),
                                             (-0.02, 0.15, 0.14, 0.09, 2.5, 0.0))):
        parts.append(lp.cone(f"GC_tuft{k}", "grinch" if k % 2 else "grinchDark", 0.03, 0.0, h,
                             sides=4, loc=(x, y, z), rot=(-rx, ry, 0)))
    # The other arm holds on to the stone.
    parts.append(stick("GC_armL", "grinch", (0.13, 0, 0.32), (0.22, 0.03, 0.04), r=0.034))
    parts.append(lp.ico("GC_handL", "grinch", 0.042, 1, loc=(0.225, 0.03, 0.04)))
    child = lp.join("Grinch_Child", parts)
    # The reaching arm points straight up, so the game can hinge it at its lowest end.
    arm = [
        stick("GC_armR", "grinch", (0, 0, 0), (0, 0, 0.3), r=0.034),
        lp.ico("GC_handR", "grinch", 0.045, 1, loc=(0, 0, 0.32), scale=(1.0, 0.6, 1.0)),
    ]
    for k, a in enumerate((-0.45, 0.0, 0.45)):
        arm.append(stick(f"GC_fingerR{k}", "grinch", (math.sin(a) * 0.02, 0, 0.33),
                         (math.sin(a) * 0.08, 0, 0.33 + math.cos(a) * 0.075), r=0.012))
    reach = lp.join("Child_Arm", arm)
    # The model faces -y, so its right side is -x.
    reach.location = (-0.13, 0, 0.32)
    lp.parent(reach, child)
    asset(child)

    # Santa in his long coat, seen from behind and as the window reflects him: hat, beard,
    # shoulders, no eyes, no arms. Heights are a standing man's; the front is -y.
    santa = [
        lp.lathe("SR_coat", "berryDark", [(0.46, 0.0), (0.4, 0.6), (0.36, 0.95), (0.35, 1.2), (0.31, 1.38), (0.17, 1.5),
                                          (0.1, 1.54)], sides=12),
        lp.torus("SR_collar", "linen", 0.17, 0.06, seg=12, sides=5, loc=(0, 0, 1.47)),
        lp.ico("SR_head", "skin", 0.125, 2, loc=(0, -0.01, 1.64), scale=(0.95, 0.95, 1.1)),
        lp.ico("SR_nose", "skin", 0.028, 1, loc=(0, -0.135, 1.635)),
        lp.ico("SR_beard", "linen", 0.15, 2, loc=(0, -0.07, 1.5), scale=(0.95, 0.7, 1.25),
               rng=rng, jit=0.012),
        lp.ico("SR_hair", "linen", 0.135, 1, loc=(0, 0.045, 1.62), scale=(1.05, 0.85, 1.0),
               rng=rng, jit=0.008),
        lp.torus("SR_brim", "linen", 0.125, 0.036, seg=12, sides=6, loc=(0, 0, 1.725)),
        lp.cone("SR_hat", "berryDark", 0.128, 0.05, 0.19, sides=9, loc=(0, 0, 1.73),
                rot=(0.05, 0.18, 0)),
        lp.cone("SR_hat_tip", "berryDark", 0.055, 0.02, 0.19, sides=7, loc=(0.03, 0.01, 1.89),
                rot=(0.1, 1.9, 0)),
        lp.ico("SR_pom", "linen", 0.045, 1, loc=(0.215, 0.0, 1.825)),
    ]
    for side in (-1, 1):
        santa.append(lp.ico(f"SR_shoulder{side}", "berryDark", 0.16, 1,
                            loc=(side * 0.27, 0, 1.31), scale=(1.0, 0.95, 1.0)))
        santa.append(lp.ico(f"SR_moustache{side}", "linen", 0.05, 1,
                            loc=(side * 0.045, -0.14, 1.59), scale=(1.3, 0.6, 0.6)))
        santa.append(lp.box(f"SR_brow{side}", "linen", (0.06, 0.03, 0.02),
                            loc=(side * 0.05, -0.115, 1.68), rot=(0, side * 0.2, 0)))
    asset(lp.join("Santa", santa))


def writing_props():
    """What the small child writes his letter with in memory II, up on the ledge."""
    rng = lp.rng_for("memory-writing")
    # A slab of rock across his knees; origin on its flat top, in the middle.
    asset(lp.join("Writing_Stone", [
        lp.lathe("WS_top", "stoneLight", [(0.3, -0.13), (0.4, -0.09), (0.42, -0.02), (0.39, 0.0)],
                 sides=9),
        # It grows out of the cliff below the ledge.
        lp.ico("WS_foot", "stone", 1.0, 2, loc=(0, -0.5, -0.85), scale=(0.62, 0.86, 0.78),
               rng=rng, jit=0.06),
    ]))
    stub = lp.join("Candle_Stub", [
        lp.lathe("CS_pool", "wax", [(0.075, 0.0), (0.06, 0.012), (0.034, 0.016)], sides=9),
        lp.lathe("CS_wax", "wax", [(0.034, 0.0), (0.031, 0.075), (0.02, 0.082)], sides=7),
        lp.cone("CS_wick", "coal", 0.004, 0.003, 0.02, sides=4, loc=(0, 0, 0.08)),
    ])
    flame = lp.lathe("Candle_Stub_Flame", "warm_glow",
                     [(0.004, 0.092), (0.014, 0.112), (0.009, 0.142), (0.0, 0.172)], sides=6)
    lp.parent(flame, stub)
    asset(stub)
    asset(lp.join("Quill", [
        stick("QU_shaft", "linen", (0, 0, 0), (0, 0, 0.2), r=0.0035),
        lp.prism("QU_vane", "snow", [(0.0, 0.07), (0.022, 0.1), (0.026, 0.17), (0.0, 0.25),
                                     (-0.016, 0.19), (-0.014, 0.1)], 0.004),
    ]))

    # His letter, curled a little at its top and bottom edges.
    def curl(y):
        return 1.3 * y * y

    bm = bmesh.new()
    rows = []
    for k in range(7):
        y = -0.13 + 0.26 * k / 6
        rows.append([bm.verts.new((x, y, curl(y) + z)) for x, z in
                     ((-0.18, 0), (0.18, 0), (0.18, 0.006), (-0.18, 0.006))])
    for a, b in zip(rows, rows[1:]):
        for i in range(4):
            j = (i + 1) % 4
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(list(reversed(rows[0])))
    bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    letter = lp.new_object("Child_Letter", bm, "paper")
    for k, (width, tilt) in enumerate(((0.2, 0.03), (0.3, -0.02), (0.27, 0.025), (0.16, -0.03))):
        y = 0.092 - k * 0.04
        line = lp.box(f"Letter_Line_{k + 1}", "ink", (width, 0.013, 0.012),
                      loc=(width / 2, 0, -0.002))
        line.location = (-0.155, y, curl(y))
        line.rotation_euler = (0, 0, tilt)
        lp.parent(line, letter)
    lp.parent(lp.cone("Letter_Seal", "berry", 0.03, 0.027, 0.016, sides=8,
                      loc=(0.05, -0.08, curl(-0.08))), letter)
    asset(letter)


def desk_props():
    """Santa at his desk in the memories: his arm, and the drawer of the study's desk."""
    arm = [
        lp.ico("SA_shoulder", "berryDark", 0.115, 1, loc=(0, 0, 0.03)),
        lp.lathe("SA_sleeve", "berryDark", [(0.1, 0.0), (0.112, 0.08), (0.1, 0.24), (0.092, 0.34),
                                            (0.1, 0.44)], sides=9),
        lp.lathe("SA_cuff", "linen", [(0.1, 0.415), (0.122, 0.43), (0.122, 0.495), (0.09, 0.51)],
                 sides=9),
        lp.ico("SA_mitten", "berry", 0.08, 2, loc=(0, 0, 0.575), scale=(0.92, 0.66, 1.3)),
        lp.ico("SA_thumb", "berry", 0.034, 1, loc=(-0.082, 0, 0.555), scale=(0.95, 0.9, 1.5)),
    ]
    asset(lp.join("Santa_Arm", arm))

    # The desk's drawer (build_desk in room.py has its closed front). Origin: the middle of the
    # front's outer face, at its bottom; the box reaches back to +y and is open on top. The front
    # covers the study's own when closed.
    w, h, deep = 0.58, 0.138, 0.38
    drawer = [
        lp.box("DD_front", "wood", (w, 0.018, h), loc=(0, 0.009, 0)),
        lp.box("DD_floor", "woodLight", (w - 0.06, deep - 0.012, 0.012), loc=(0, 0.007 + deep / 2, 0.015)),
        lp.cone("DD_knob", "brass", 0.013, 0.022, 0.03, sides=8, loc=(0, 0.004, h / 2),
                rot=(math.pi / 2, 0, 0)),
    ]
    for side in (-1, 1):
        drawer.append(lp.box(f"DD_side{side}", "woodDark", (0.014, deep, 0.105),
                             loc=(side * (w / 2 - 0.034), 0.013 + deep / 2, 0.005)))
    drawer = lp.join("Desk_Drawer", drawer)
    # In front of the study's closed front and its knob, which would otherwise show in the drawer.
    back = lp.box("Desk_Drawer_Back", "woodDark", (w - 0.09, 0.04, 0.1), loc=(0, 0.01, 0.03))
    lp.parent(back, drawer)
    asset(drawer)


def study_props():
    """
    Memory III: the study fifty years ago (src/room/pastStudy.ts), only the corner round the desk
    and the window. Laid out like room.py, so a cut between the two keeps every edge in place;
    the drawer that opens is Desk_Drawer, the map on the desk is painted by the game.
    """
    rng = lp.rng_for("past-study")
    half_w, wall_y, height = 2.6, 2.2, 3.0
    parts = [lp.box("PS_sub", "woodDark", (5.18, 4.76, 0.1), loc=(0, -0.2, -0.12))]
    for i in range(13):
        shade = "wood" if rng.random() < 0.7 else "woodLight"
        parts.append(lp.box(f"PS_plank{i}", shade, (0.388, 4.8, 0.1),
                            loc=(-half_w + 0.4 * (i + 0.5), -0.2, -0.1)))
    # The window wall round its opening, the wall on the right, wainscot and rail.
    win, z0, z1 = 1.0, 1.0, 2.45
    parts += [
        lp.box("PS_under", "plaster", (5.2, 0.2, z0 - 0.03), loc=(0, wall_y + 0.1, 0)),
        lp.box("PS_over", "plaster", (5.2, 0.2, height - z1), loc=(0, wall_y + 0.1, z1)),
        lp.box("PS_right", "plaster", (0.2, 5.0, height), loc=(half_w + 0.1, -0.2, 0)),
        lp.box("PS_wains", "woodDark", (5.16, 0.04, 0.9), loc=(0, wall_y - 0.02, 0)),
        lp.box("PS_wains_r", "woodDark", (0.04, 4.76, 0.9), loc=(half_w - 0.02, -0.2, 0)),
        lp.box("PS_rail", "wood", (5.2, 0.09, 0.05), loc=(0, wall_y - 0.045, 0.875)),
        lp.box("PS_rail_r", "wood", (0.09, 4.8, 0.05), loc=(half_w - 0.045, -0.2, 0.875)),
        lp.box("PS_sill", "woodLight", (2.1, 0.48, 0.06), loc=(0, wall_y - 0.06, z0 - 0.06)),
        lp.box("PS_head", "woodLight", (2.16, 0.22, 0.08), loc=(0, wall_y + 0.1, z1 - 0.01)),
    ]
    for side in (-1, 1):
        parts.append(lp.box(f"PS_side{side}", "plaster", (half_w - win, 0.2, z1 - z0 + 0.03),
                            loc=(side * (win + half_w) / 2, wall_y + 0.1, z0 - 0.03)))
        parts.append(lp.box(f"PS_jamb{side}", "woodLight", (0.08, 0.24, z1 - z0 - 0.01),
                            loc=(side * (win + 0.03), wall_y + 0.1, z0)))
    # Two casements: the left one shut, the right one blown open into the room.
    leaf_w, leaf_h = 0.96, z1 - z0 - 0.04

    def casement(name, hinge_x, turn, sign):
        out = []
        for x in (0.03, leaf_w - 0.03):
            out.append(lp.box(f"{name}_v{x}", "woodLight", (0.06, 0.05, leaf_h),
                              loc=(sign * x, 0, 0)))
        for z in (0.0, leaf_h * 0.5 - 0.03, leaf_h - 0.06):
            out.append(lp.box(f"{name}_h{z}", "woodLight", (leaf_w - 0.02, 0.03, 0.06),
                              loc=(sign * leaf_w / 2, 0, z + 0.005 - 0.01 * (z > 1))))
        ob = lp.join(name, out)
        ob.location = (hinge_x, wall_y + 0.04, z0 + 0.02)
        ob.rotation_euler = (0, 0, turn)
        apply_all(ob)
        return ob

    parts.append(casement("PS_leafL", -win + 0.01, 0, 1))
    parts.append(casement("PS_leafR", win - 0.01, 1.15, -1))
    # The curtain beside the desk, as it hangs today.
    for k in range(5):
        parts.append(lp.cone(f"PS_curtain{k}", "berryDark" if k % 2 else "berry", 0.085, 0.07, 2.5 + 0.02 * (k % 2),
                             sides=6, loc=(1.16 + k * 0.1, wall_y - 0.3 + 0.03 * (k % 2), 0.12)))
    # The wall clock, its pendulum and its hands.
    cx, cz, cy = 1.85, 2.0, wall_y
    flat = (math.pi / 2, 0, 0)
    parts += [
        lp.cone("PS_clock", "woodDark", 0.33, 0.33, 0.06, sides=12, loc=(cx, cy - 0.01, cz), rot=flat),
        lp.cone("PS_face", "paper", 0.28, 0.28, 0.03, sides=12, loc=(cx, cy - 0.055, cz), rot=flat),
        lp.box("PS_hour", "coal", (0.03, 0.02, 0.15), loc=(cx, cy - 0.095, cz), rot=(0, 0.6, 0)),
        lp.box("PS_minute", "coal", (0.018, 0.02, 0.22), loc=(cx, cy - 0.118, cz), rot=(0, -1.1, 0)),
        lp.box("PS_case", "woodDark", (0.22, 0.07, 0.5), loc=(cx, cy - 0.035, cz - 0.8)),
        lp.box("PS_rod", "straw", (0.03, 0.02, 0.3), loc=(cx, cy - 0.085, cz - 0.77)),
        lp.cone("PS_bob", "straw", 0.06, 0.06, 0.02, sides=10, loc=(cx, cy - 0.1, cz - 0.78), rot=flat),
    ]
    # The desk of room.py, board for board, with its shut drawer.
    dx, dy, w, d, h = 1.7, 1.0, 1.3, 0.75, 0.78
    front = dy - d / 2
    parts += [
        lp.box("PS_top", "woodDark", (w, d, 0.06), loc=(dx, dy, h - 0.06)),
        lp.box("PS_back", "wood", (w - 0.1, 0.04, 0.22), loc=(dx, dy + d / 2 - 0.06, h - 0.31)),
        lp.box("PS_case_front", "woodDark", (w - 0.18, 0.03, 0.17), loc=(dx, front + 0.07, h - 0.225)),
        lp.box("PS_drawer", "wood", (0.56, 0.03, 0.118), loc=(dx, front + 0.05, h - 0.199)),
    ]
    for sx in (-1, 1):
        for sy in (-1, 1):
            parts.append(lp.box(f"PS_leg{sx}{sy}", "woodDark", (0.07, 0.07, h - 0.06),
                                loc=(dx + sx * (w / 2 - 0.06), dy + sy * (d / 2 - 0.06), 0)))
    # The candle, the ink with its quill, and the letters he did answer, tied in a bundle.
    parts += [
        lp.cone("PS_holder", "brass", 0.07, 0.07, 0.03, sides=8, loc=(dx + 0.45, dy - 0.2, h + 0.005)),
        lp.cone("PS_candle", "wax", 0.03, 0.03, 0.22, sides=6, loc=(dx + 0.45, dy - 0.2, h + 0.03)),
        lp.cone("PS_ink", "ink", 0.045, 0.04, 0.08, sides=6, loc=(dx - 0.5, dy + 0.27, h)),
        lp.prism("PS_quill", "linen", [(0, 0), (0.02, 0.09), (0.018, 0.2), (-0.004, 0.27), (-0.016, 0.16),
                                       (-0.01, 0.07)], 0.006, loc=(dx - 0.5, dy + 0.27, h + 0.05),
                 rot=(0.1, 0.35, 0.5)),
    ]
    for k in range(9):
        parts.append(lp.box(f"PS_letter{k}", "paper" if k % 2 else "linen", (0.2, 0.14, 0.013),
                            loc=(dx - 0.53, dy - 0.16, h + 0.001 + k * 0.0145),
                            rot=(0, 0, rng.uniform(-0.12, 0.12))))
    parts.append(lp.box("PS_string", "berryDark", (0.02, 0.19, 0.15), loc=(dx - 0.53, dy - 0.16, h)))
    study = lp.join("Past_Study", parts)
    flame = lp.cone("Past_Study_Flame", "warm_glow", 0.016, 0.0, 0.06, sides=5,
                    loc=(dx + 0.45, dy - 0.2, h + 0.255))
    lp.parent(flame, study)
    asset(study)

    # A corner of the letter caught in the drawer: flat between the boards, then bent down.
    bm = bmesh.new()
    rows = [(0.045, 0.0, 0.08), (-0.012, 0.0, 0.052), (-0.036, -0.012, 0.026), (-0.055, -0.03, 0.002)]
    top = [[bm.verts.new((x, y, z)) for x in (-half, half)] for y, z, half in rows]
    low = [[bm.verts.new((x, y + 0.002, z - 0.004)) for x in (-half, half)] for y, z, half in rows]
    for a, b, c, e in zip(top, top[1:], low, low[1:]):
        bm.faces.new((a[0], b[0], b[1], a[1]))
        bm.faces.new((c[0], c[1], e[1], e[0]))
        bm.faces.new((a[0], c[0], e[0], b[0]))
        bm.faces.new((a[1], b[1], e[1], c[1]))
    bm.faces.new((top[0][0], top[0][1], low[0][1], low[0][0]))
    bm.faces.new((top[-1][1], top[-1][0], low[-1][0], low[-1][1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    asset(lp.new_object("Letter_Corner", bm, "paper"))


def finale_props():
    """The finale (docs/ISTORIJA.md "Kat-scenos"): the table on the Ice Mountain and who comes to it."""
    rng = lp.rng_for("finale")

    # The child of memory_props on his feet, his arm up with the lantern. Origin on the ground,
    # front -y; only ever seen from behind, so again no face.
    child = [
        lp.lathe("CS_body", "grinch", [(0.1, 0.2), (0.165, 0.26), (0.172, 0.37), (0.14, 0.51), (0.09, 0.61)], sides=9),
        lp.ico("CS_head", "grinch", 0.155, 2, loc=(0, -0.02, 0.74), scale=(1.0, 0.98, 1.02), rng=rng, jit=0.008),
        lp.torus("CS_scarf", "berry", 0.115, 0.042, seg=10, sides=5, loc=(0, 0, 0.595)),
        lp.box("CS_scarf_end", "berry", (0.085, 0.035, 0.36), loc=(0.07, 0.19, 0.24), rot=(0.12, 0.12, 0)),
        lp.box("CS_scarf_fringe", "berryDark", (0.11, 0.06, 0.04), loc=(0.07, 0.19, 0.22), rot=(0.12, 0.12, 0)),
        stick("CS_armL", "grinch", (0.13, 0, 0.53), (0.24, -0.02, 0.3), r=0.034),
        lp.ico("CS_handL", "grinch", 0.042, 1, loc=(0.245, -0.02, 0.29)),
    ]
    for side in (-1, 1):
        child.append(lp.cone(f"CS_ear{side}", "grinchDark", 0.042, 0.0, 0.13, sides=4,
                             loc=(side * 0.105, 0.02, 0.82), rot=(-0.5, side * 0.5, 0)))
        child.append(stick(f"CS_leg{side}", "grinch", (side * 0.075, 0, 0.26), (side * 0.085, 0, 0.05), r=0.048))
        child.append(lp.ico(f"CS_foot{side}", "grinch", 0.055, 1, loc=(side * 0.085, -0.04, 0.035),
                            scale=(0.9, 1.6, 0.6)))
    for k, (x, y, z, h, rx, ry) in enumerate(((0, 0.0, 0.87, 0.11, 0.35, 0.15), (0.03, 0.02, 0.86, 0.09, 0.6, 0.5),
                                             (-0.03, 0.03, 0.86, 0.08, 0.7, -0.5), (0.06, 0.13, 0.46, 0.09, 2.5, 0.2),
                                             (-0.07, 0.13, 0.41, 0.09, 2.5, -0.2), (-0.02, 0.15, 0.35, 0.09, 2.5, 0.0))):
        child.append(lp.cone(f"CS_tuft{k}", "grinch" if k % 2 else "grinchDark", 0.03, 0.0, h, sides=4,
                             loc=(x, y, z), rot=(-rx, ry, 0)))
    asset(lp.join("Child_Stand", child))
    # The hand is closed round the lantern's ring, 0.32 along.
    asset(lp.join("Child_Lantern_Arm", [
        stick("CL_arm", "grinch", (0, 0, -0.02), (0, 0, 0.3), r=0.034),
        lp.ico("CL_hand", "grinch", 0.046, 1, loc=(0, 0, 0.32), scale=(1.0, 1.0, 0.95)),
    ]))

    # Santa from the front: the memories only ever showed his back, or his face in a dark window.
    face = []
    for side in (-1, 1):
        face.append(lp.uvsphere(f"SF_eye{side}", "coal", 0.0135, 7, 5, loc=(side * 0.044, -0.121, 1.652), scale=(1, 0.7, 1.15)))
        face.append(lp.uvsphere(f"SF_glint{side}", "snow", 0.0045, 5, 4, loc=(side * 0.044 + 0.005, -0.13, 1.658)))
        face.append(lp.ico(f"SF_cheek{side}", "cheek", 0.03, 2, loc=(side * 0.066, -0.094, 1.617), scale=(1.0, 0.62, 0.7)))
    asset(lp.join("Santa_Face", face))

    # Santa from the chest up, for the sleigh: the whole coat would come out through its floor.
    rider = bpy.data.objects["Santa"].copy()
    rider.data = rider.data.copy()
    bpy.context.scene.collection.objects.link(rider)
    bm = bmesh.new()
    bm.from_mesh(rider.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0.72),
                           plane_no=(0, 0, 1), clear_inner=True)
    bm.to_mesh(rider.data)
    bm.free()
    rider.name = rider.data.name = "Santa_Rider"
    asset(rider)

    # The sleigh: a high curled back, gold edges, runners of dark wood; Santa sits at y = 0.35.
    side_view = [(-0.95, 0.42), (-0.6, 0.16), (0.75, 0.16), (1.0, 0.45), (1.12, 1.15), (0.98, 1.2), (0.75, 0.82),
                 (0.1, 0.68), (-0.45, 0.72), (-0.8, 0.95), (-1.02, 0.92)]
    turn = (0, 0, math.pi / 2)
    sleigh = [lp.box("SS_floor", "woodDark", (0.94, 1.5, 0.05), loc=(0, 0.05, 0.18))]
    for side in (-1, 1):
        sleigh.append(lp.prism(f"SS_wall{side}", "berry", side_view, 0.06, loc=(side * 0.48, 0, 0), rot=turn))
        # Past the wall's front edge, so its end is not in the edge's plane.
        rim = [*side_view[4:-1], (-1.06, 0.915)]
        for k, (u, v) in enumerate(zip(rim, rim[1:])):
            sleigh.append(stick(f"SS_rim{side}{k}", "gold", (side * 0.48, u[0], u[1]), (side * 0.48, v[0], v[1]), r=0.04))
        runner = [(-1.3, 0.42), (-1.42, 0.3), (-1.36, 0.14), (-1.15, 0.05), (1.15, 0.05), (1.3, 0.1)]
        for k, (u, v) in enumerate(zip(runner, runner[1:])):
            sleigh.append(stick(f"SS_run{side}{k}", "woodDark", (side * 0.42, u[0], u[1]), (side * 0.42, v[0], v[1]), r=0.032))
        for k, y in enumerate((-0.55, 0.1, 0.7)):
            sleigh.append(lp.box(f"SS_post{side}{k}", "woodDark", (0.05, 0.05, 0.2), loc=(side * 0.42, y, 0.05)))
        # A long rein past the deer on this side of the shaft.
        sleigh.append(stick(f"SS_rein{side}", "woodDark", (side * 0.3, -0.95, 0.85), (side * 0.2, -4.6, 0.95), r=0.012))
    sleigh += [
        lp.box("SS_back", "berry", (0.94, 0.08, 0.6), loc=(0, 0.97, 0.5), rot=(-0.18, 0, 0)),
        lp.box("SS_front", "berry", (0.94, 0.08, 0.5), loc=(0, -0.82, 0.38), rot=(0.18, 0, 0)),
        lp.box("SS_seat", "woodLight", (0.88, 0.4, 0.08), loc=(0, 0.45, 0.52)),
        lp.ico("SS_sack", "straw", 0.36, 1, loc=(0.05, 0.86, 0.95), scale=(1.1, 0.75, 0.95), rng=rng, jit=0.03),
    ]
    asset(lp.join("Santa_Sleigh", sleigh))

    # A sleigh's reindeer in one piece, but for its legs: the game stretches them in the air and
    # stands them on the snow. Origin on the ground, front -y.
    deer = [
        lp.ico("SD_body", "reindeer", 0.36, 2, loc=(0, 0, 0.86), scale=(0.72, 1.5, 0.78), rng=rng, jit=0.012),
        lp.ico("SD_belly", "reindeerLight", 0.27, 1, loc=(0, 0.02, 0.76), scale=(0.72, 1.45, 0.75)),
        tuft("SD_tail", "reindeerLight", (0, 0.48, 0.95), (0, 0.7, 0.6), 0.16, 0.07, 5),
        stick("SD_neck", "reindeer", (0, -0.34, 0.95), (0, -0.62, 1.34), r=0.095),
        lp.ico("SD_ruff", "reindeerLight", 0.15, 1, loc=(0, -0.52, 1.1), scale=(0.85, 0.8, 1.3)),
        lp.ico("SD_head", "reindeer", 0.14, 2, loc=(0, -0.72, 1.42), scale=(0.8, 1.3, 0.85)),
        lp.ico("SD_muzzle", "reindeerLight", 0.09, 1, loc=(0, -0.89, 1.37), scale=(0.85, 1.05, 0.8)),
        lp.uvsphere("SD_nose", "coal", 0.032, 6, 4, loc=(0, -0.985, 1.39)),
        lp.torus("SD_collar", "berry", 0.15, 0.028, seg=10, sides=4, loc=(0, -0.47, 1.12), rot=(0.62, 0, 0)),
        lp.torus("SD_girth", "berry", 0.272, 0.02, seg=12, sides=4, loc=(0, 0.02, 0.86), rot=(math.pi / 2, 0, 0)),
        lp.uvsphere("SD_bell", "gold", 0.045, 7, 5, loc=(0, -0.61, 0.99)),
    ]
    for side in (-1, 1):
        deer.append(lp.uvsphere(f"SD_eye{side}", "coal", 0.02, 6, 4, loc=(side * 0.095, -0.79, 1.45)))
        deer.append(tuft(f"SD_ear{side}", "reindeer", (side * 0.08, -0.64, 1.5), (side, 0.25, 0.25), 0.15, 0.04))
        points = [(0.05, -0.66, 1.53), (0.16, -0.58, 1.72), (0.3, -0.5, 1.84), (0.33, -0.56, 2.04)]
        points = [(side * x, y, z) for x, y, z in points]
        for k, (u, v) in enumerate(zip(points, points[1:])):
            deer.append(stick(f"SD_ant{side}{k}", "antler", u, v, r=0.02 - 0.003 * k))
        deer.append(stick(f"SD_tine{side}a", "antler", points[1], (side * 0.13, -0.74, 1.84), r=0.014))
        deer.append(stick(f"SD_tine{side}b", "antler", points[2], (side * 0.42, -0.42, 1.98), r=0.013))
    deer = lp.join("Sleigh_Deer", deer)
    for name, y, bend in (("Deer_Front", -0.33, 0.05), ("Deer_Hind", 0.36, -0.07)):
        legs = []
        for side in (-1, 1):
            x = side * 0.13
            knee = (x, y - bend, 0.42)
            legs += [stick(f"{name}_t{side}", "reindeer", (x, y, 0.85), knee, r=0.05),
                     stick(f"{name}_s{side}", "reindeer", knee, (x, y, 0.07), r=0.034),
                     lp.box(f"{name}_h{side}", "coal", (0.095, 0.11, 0.09), loc=(x, y - 0.01, 0))]
        legs = lp.join(name, legs)
        lp.parent(legs, deer)
    asset(deer)

    # The lantern put out for a guest.
    lantern = [
        lp.cone("TL_foot", "iron", 0.085, 0.075, 0.03, sides=6),
        lp.cone("TL_roof", "iron", 0.09, 0.03, 0.06, sides=6, loc=(0, 0, 0.225)),
        lp.cone("TL_cap", "iron", 0.03, 0.026, 0.025, sides=6, loc=(0, 0, 0.28)),
        lp.torus("TL_ring", "iron", 0.036, 0.007, seg=10, sides=4, loc=(0, 0, 0.335), rot=(math.pi / 2, 0, 0)),
    ]
    for k in range(6):
        a = k / 6 * math.tau
        lantern.append(stick(f"TL_bar{k}", "iron", (math.cos(a) * 0.069, math.sin(a) * 0.069, 0.02),
                             (math.cos(a) * 0.069, math.sin(a) * 0.069, 0.235), r=0.006))
    lantern = lp.join("Table_Lantern", lantern)
    lp.parent(lp.join("Table_Lantern_Glass", [lp.cone("TLG", "warm_glow", 0.053, 0.053, 0.19, sides=6, loc=(0, 0, 0.032))]),
              lantern)
    lp.parent(lp.join("Table_Lantern_Flame", [lp.ico("TLF", "flame_glow", 0.03, 1, loc=(0, 0, 0.11), scale=(0.8, 0.8, 1.7))]),
              lantern)
    asset(lantern)

    # The mouth of his cave: a tunnel of dark rock through a snowy outcrop, closed at the back.
    bm = bmesh.new()
    sides = 16
    # (y, half width, top, shake); the floor stays flat, a little under the snow.
    rings = [(3.4, 1.15, 2.6, 0.08), (1.6, 1.2, 2.75, 0.12), (0.1, 0.95, 2.45, 0.1), (-0.35, 1.25, 2.85, 0.12),
             (0.1, 2.2, 3.7, 0.3), (1.6, 2.9, 4.2, 0.35), (3.6, 2.5, 3.6, 0.3)]
    loops = []
    for y, w, top, shake in rings:
        ring = []
        for i in range(sides):
            a = math.pi * i / (sides - 1)
            s = shake if 0 < i < sides - 1 else shake * 0.4
            ring.append(bm.verts.new((math.cos(a) * w + rng.uniform(-s, s), y + rng.uniform(-s, s) * 0.8,
                                      math.sin(a) ** 0.75 * top - 0.12 + (rng.uniform(-s, s) if 0 < i < sides - 1 else 0))))
        loops.append(ring)
    for k, (u, v) in enumerate(zip(loops, loops[1:])):
        for i in range(sides - 1):
            face = bm.faces.new((u[i], u[i + 1], v[i + 1], v[i]))
            face.material_index = 0 if k < 3 else 1
    bm.faces.new(loops[0])
    bm.faces.new(loops[-1]).material_index = 1
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(face.normal.z for face in bm.faces if face.calc_center_median().z > 3.2) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    for face in bm.faces:
        # Snow lies on what faces up, outside.
        if face.material_index == 1 and face.normal.z > 0.5:
            face.material_index = 2
    mouth = lp.new_object("CM_rock", bm, "caveRock")
    for name in ("stone", "snow"):
        mouth.data.materials.append(lp.mat(name))
    # The terrace ends inside the cave: rock under the last of its snow.
    floor = lp.box("CM_floor", "caveRock", (2.5, 2.4, 0.4), loc=(0, 2.35, -0.48))
    asset(lp.join("Cave_Mouth", [mouth, floor]))

    # The flat ledge the table stands on, its snow at z = 0, falling away towards -y.
    terrace = [
        lp.lathe("MT_rock", "stone", [(0.55, -9.0), (0.8, -5.0), (0.86, -2.2), (0.98, -0.9), (0.97, -0.1)], sides=15),
        lp.lathe("MT_snow", "snow", [(0.99, -0.34), (1.03, -0.16), (1.0, -0.03), (0.93, 0.0)], sides=15),
    ]
    for ob in terrace:
        for v in ob.data.vertices:
            a = math.atan2(v.co.y, v.co.x)
            wave = 1 + 0.07 * math.sin(3 * a + 0.6) + 0.05 * math.sin(5 * a + 2.0)
            v.co.x *= 6.4 * wave
            v.co.y = v.co.y * 4.6 * wave + 1.6
    asset(lp.join("Mountain_Terrace", terrace))


def build():
    lp.clear_scene()
    pedestal()
    trees()
    ice_spell_props()
    houses()
    lamp()
    fence()
    present()
    shard()
    bell()
    bell_post()
    sign_stone()
    reindeer()
    rocks()
    small_props()
    lakes_props()
    bridges_props()
    cave_props()
    mountain_props()
    grinch_body("Grinch_Stand", False)
    grinch_body("Grinch_Sit", True)
    grinch_head()
    grinch_arm()
    charm_props()
    grinch_hand()
    memory_props()
    desk_props()
    writing_props()
    study_props()
    finale_props()
    for ob in bpy.data.objects:
        if ob.type == "MESH" and ob.parent is None and ob not in TOP:
            raise RuntimeError(f"stray object {ob.name}")


def export(path):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=False,
        export_texcoords=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
        export_materials="EXPORT",
    )
    print("EXPORTED", path)


build()
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
if "--export" in argv:
    export(argv[argv.index("--export") + 1])
tris = sum(len(o.data.loop_triangles) for o in bpy.data.objects if o.type == "MESH" and
           (o.data.calc_loop_triangles() or True))
print("KIT OK", len(TOP), "assets", tris, "triangles")
