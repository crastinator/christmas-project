"""Santa's study (menu room) – low-poly, flat-shaded, built entirely from code.

Run headless to regenerate the game asset:
    blender -b --factory-startup --python art/blender/room.py -- --export public/models/room.glb
Or exec() it inside a live Blender to preview (no export without --export).

Blender axes: x right, y into the room towards the window wall, z up.
glTF export converts to three.js axes (x, z, -y).

Named nodes the game relies on (see src/room/roomView.ts):
  Slot_1..Slot_4        empties on the sill where the snow globes stand
  Fire, Fire_Embers     flame mesh (flickers, can be put out) and the glowing embers under it
  Clock_Hour/Minute     hands, origin at the clock centre, pointing to 12
  Toy_*                 empties at a pivot; their children move together (room toys, see
                        src/room/toys.ts): Pendulum, Stocking_1/2, Straw, Quill, DeskFlame,
                        Tie_1/2 (curtain tie-backs), Present_1/2/3,
                        Tree (Tree_Bulbs_Warm/Red/Green + Tree_Star)
  Curtain_1/2           curtains with a "Closed" shape key (morph target)
  Hit_<Name>[_n]        empties whose scale is the half-size of a click box
  Light_Fire/Candle/Tree   empties marking point lights
  Shot_Wide             empty: menu camera position; Shot_Target: where it looks
"""

import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

random.seed(20261224)

# --------------------------------------------------------------------------- materials


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h):
    return tuple(srgb_to_linear(((h >> s) & 0xFF) / 255) for s in (16, 8, 0)) + (1.0,)


MATS = {
    # name: (hex, roughness, metallic, emissive strength)
    "WoodDark": (0x4E3122, 0.8, 0.0, 0),
    "Wood": (0x8A5A3B, 0.75, 0.0, 0),
    "WoodLight": (0xB07A4F, 0.7, 0.0, 0),
    "Plaster": (0xE6D5BC, 0.95, 0.0, 0),
    "Wainscot": (0x6B3F2A, 0.8, 0.0, 0),
    "Stone": (0x9C948A, 0.95, 0.0, 0),
    "StoneDark": (0x736C64, 0.95, 0.0, 0),
    "Soot": (0x17120F, 1.0, 0.0, 0),
    "Red": (0xC8323C, 0.7, 0.0, 0),
    "RedDark": (0x8E2A30, 0.85, 0.0, 0),
    "Pine": (0x2F5D50, 0.85, 0.0, 0),
    "Gold": (0xE9B949, 0.35, 0.8, 0),
    "Brass": (0xC9A24A, 0.4, 0.7, 0),
    "White": (0xF4F7FB, 0.8, 0.0, 0),
    "Parchment": (0xE8D3A5, 0.9, 0.0, 0),
    "Ink": (0x2A2A35, 0.6, 0.0, 0),
    "Straw": (0xD9B25C, 0.8, 0.0, 0),
    "Candle": (0xF3EAD8, 0.6, 0.0, 0),
    "Glass": (0xBFD3EA, 0.1, 0.0, 0),
    "Fire": (0xFF7A20, 1.0, 0.0, 1.8),
    "Ember": (0xFF5A1F, 1.0, 0.0, 1.5),
    "Flame": (0xFFD27A, 1.0, 0.0, 2.5),
    "BulbWarm": (0xFFC874, 1.0, 0.0, 2.5),
    "BulbRed": (0xFF5A5A, 1.0, 0.0, 2.5),
    "BulbGreen": (0x8BE08B, 1.0, 0.0, 2.5),
}


def material(name):
    mat = bpy.data.materials.get(name)
    if mat:
        return mat
    hex_, rough, metal, emit = MATS[name]
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgba(hex_)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emit:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(hex_)
        bsdf.inputs["Emission Strength"].default_value = emit
    mat.diffuse_color = hex_rgba(hex_)
    return mat


# --------------------------------------------------------------------------- primitives

ROOT = None


def finish(obj, mat, name=None):
    obj.data.materials.clear()
    obj.data.materials.append(material(mat))
    for p in obj.data.polygons:
        p.use_smooth = False
    if name:
        obj.name = name
        obj.data.name = name
    obj.parent = ROOT
    return obj


def mesh_obj(name, bm):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def box(center, size, mat, name="box", rot_z=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    if rot_z:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(rot_z, 3, "Z"))
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(mesh_obj(name, bm), mat)


def cyl(center, radius, depth, mat, segs=8, name="cyl", axis="Z", radius2=None, rot=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=segs,
        radius1=radius,
        radius2=radius if radius2 is None else radius2,
        depth=depth,
    )
    if axis == "X":
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "Y"))
    elif axis == "Y":
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
    if rot:
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(rot, 3, "Z"))
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(mesh_obj(name, bm), mat)


def ico(center, radius, mat, name="ico", subdiv=1):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    bmesh.ops.translate(bm, vec=Vector(center), verts=bm.verts)
    return finish(mesh_obj(name, bm), mat)


def empty(name, loc, scale=(1, 1, 1)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "CUBE" if name.startswith("Hit_") else "PLAIN_AXES"
    e.location = loc
    e.scale = scale
    e.parent = ROOT
    bpy.context.scene.collection.objects.link(e)
    return e


def group(name, pivot):
    """An empty at a pivot point; adopt() parents meshes to it without moving them."""
    e = empty(name, pivot)
    bpy.context.view_layer.update()
    return e


def adopt(parent, *objs):
    for o in objs:
        o.parent = parent
        o.matrix_parent_inverse = parent.matrix_world.inverted()
    return parent


# --------------------------------------------------------------------------- room

W, D0, D1, H = 2.6, -2.6, 2.2, 3.0  # half width, front y, window wall y, height
WIN_X, WIN_Z0, WIN_Z1 = 1.0, 1.0, 2.45  # window half width, bottom, top
SILL_Z = WIN_Z0
# The curtain rod stands out from the wall in front of the globes on the deep sill, so drawn
# curtains hang in front of them instead of cutting through them.
ROD_Y = D1 - 0.36


def build_shell():
    # floor planks
    n = 13
    pw = 2 * W / n
    for i in range(n):
        x = -W + pw * (i + 0.5)
        box((x, (D0 + D1) / 2, -0.05), (pw - 0.012, D1 - D0, 0.1), random.choice(["Wood", "WoodLight", "Wood"]))
    # dark subfloor: the gaps between planks show it instead of the night sky behind the room;
    # 1 cm short of the plank ends, which the pulled-back portrait camera sees
    box((0, (D0 + D1) / 2, -0.06), (2 * W, D1 - D0 - 0.02, 0.1), "WoodDark")
    # rug (two flat octagons)
    cyl((0.1, -0.2, 0.006), 1.25, 0.012, "RedDark", segs=10)
    cyl((0.1, -0.2, 0.013), 1.05, 0.012, "Red", segs=10)
    cyl((0.1, -0.2, 0.02), 0.55, 0.012, "Gold", segs=10)

    # walls (inner faces at x=±W, y=D1); front wall omitted (camera side)
    t = 0.2
    box((-W - t / 2, (D0 + D1) / 2, H / 2), (t, D1 - D0 + 2 * t, H), "Plaster")
    box((W + t / 2, (D0 + D1) / 2, H / 2), (t, D1 - D0 + 2 * t, H), "Plaster")
    # back wall around the window opening
    yb = D1 + t / 2
    # below the sill's top (the sill covers it), not in its plane; the side pieces come down
    # to the same height, so no slit opens beside the sill
    wall_top = WIN_Z0 - 0.03
    box((0, yb, wall_top / 2), (2 * W, t, wall_top), "Plaster")
    box((0, yb, (WIN_Z1 + H) / 2), (2 * W, t, H - WIN_Z1), "Plaster")
    side_w = W - WIN_X
    for s in (-1, 1):
        box((s * (WIN_X + side_w / 2), yb, (wall_top + WIN_Z1) / 2), (side_w, t, WIN_Z1 - wall_top), "Plaster")
    # ceiling + beams
    box((0, (D0 + D1) / 2, H + 0.05), (2 * W + 0.4, D1 - D0 + 0.4, 0.1), "WoodDark")
    for y in (-1.6, -0.3, 1.0):
        box((0, y, H - 0.09), (2 * W, 0.18, 0.18), "WoodDark")

    # wainscot panels + rail on the three walls
    wz = 0.9
    box((-W + 0.02, (D0 + D1) / 2, wz / 2), (0.04, D1 - D0, wz), "Wainscot")
    box((W - 0.02, (D0 + D1) / 2, wz / 2), (0.04, D1 - D0, wz), "Wainscot")
    for s in (-1, 1):
        box((s * (WIN_X + 0.25 + side_w / 2), D1 - 0.02, wz / 2), (side_w, 0.04, wz), "Wainscot")
    box((0, D1 - 0.02, wz / 2), (2 * WIN_X + 0.5, 0.04, wz), "Wainscot")
    # rail and skirting run 1 cm past the wainscot's front end, so their ends are not in its plane
    for x in (-W + 0.05, W - 0.05):
        box((x, (D0 + D1) / 2 - 0.005, wz), (0.08, D1 - D0 + 0.01, 0.05), "WoodDark")
    box((0, D1 - 0.05, wz), (2 * W, 0.08, 0.05), "WoodDark")
    # skirting
    box((-W + 0.03, (D0 + D1) / 2 - 0.005, 0.06), (0.06, D1 - D0 + 0.01, 0.12), "WoodDark")
    box((W - 0.03, (D0 + D1) / 2 - 0.005, 0.06), (0.06, D1 - D0 + 0.01, 0.12), "WoodDark")


def build_window():
    y = D1 + 0.1
    fw = 0.08  # frame width
    # outer frame; the head 1 cm below the lintel, so the two faces do not z-fight
    box((0, y, WIN_Z1 + fw / 2 - 0.01), (2 * WIN_X + 2 * fw, 0.22, fw), "WoodLight")
    for s in (-1, 1):
        # 1 cm proud of the plaster reveal, so the two faces do not z-fight
        box((s * (WIN_X + fw / 2 - 0.01), y, (WIN_Z0 + WIN_Z1) / 2), (fw, 0.22, WIN_Z1 - WIN_Z0), "WoodLight")
    # mullions (cross + extra transom)
    box((0, y + 0.06, (WIN_Z0 + WIN_Z1) / 2), (0.05, 0.06, WIN_Z1 - WIN_Z0), "WoodLight")
    for z in (WIN_Z0 + 0.62, WIN_Z0 + 1.1):
        box((0, y + 0.06, z), (2 * WIN_X, 0.06, 0.045), "WoodLight")
    # glass (replaced by a frosted shader in the game)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((WIN_X, (WIN_Z1 - WIN_Z0) / 2, 1)), verts=bm.verts)
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, "X"))
    bmesh.ops.translate(bm, vec=Vector((0, y + 0.1, (WIN_Z0 + WIN_Z1) / 2)), verts=bm.verts)
    finish(mesh_obj("Window_Glass", bm), "Glass", "Window_Glass")
    # deep sill
    # the sill ends where the curtains begin, so their cloth never cuts through it; at the back
    # it reaches the wall's outer face, covering the wall's top
    box((0, D1 - 0.1, SILL_Z - 0.03), (2 * WIN_X + 0.1, 0.6, 0.06), "WoodLight")
    box((0, D1 - 0.38, SILL_Z - 0.1), (2 * WIN_X + 0.06, 0.05, 0.1), "Wood")
    for i, x in enumerate((-0.72, -0.24, 0.24, 0.72)):
        empty(f"Slot_{i + 1}", (x, D1 - 0.08, SILL_Z))
    # curtains: wavy strips, gathered by a tie-back
    for s in (-1, 1):
        curtain(s)
    # curtain rod
    cyl((0, ROD_Y, WIN_Z1 + 0.22), 0.025, 2 * WIN_X + 1.2, "Brass", axis="X", segs=6)
    for s in (-1, 1):
        ico((s * (WIN_X + 0.6), ROD_Y, WIN_Z1 + 0.22), 0.05, "Brass")
        box((s * (WIN_X + 0.5), (D1 + ROD_Y) / 2, WIN_Z1 + 0.22), (0.03, D1 - ROD_Y, 0.03), "Brass")
        empty(f"Hit_Curtain_{1 if s < 0 else 2}", (s * (WIN_X + 0.25), ROD_Y, 1.3), (0.32, 0.1, 1.0))
    empty("Hit_Window", (0, y + 0.08, (WIN_Z0 + WIN_Z1) / 2), (WIN_X, 0.02, (WIN_Z1 - WIN_Z0) / 2))


SILL_FRONT = D1 - 0.4  # front edge of the deep sill


def curtain_shape(bm, side, closed):
    """Curtain cloth; open = gathered at the tie-back, closed = drawn straight along the rod.

    Closed, the cloth hangs straight along the rod in front of the globes, folds over the front
    edge of the sill and drops to the floor.
    """
    cols, rows = 12, 12
    top, bottom = WIN_Z1 + 0.2, 0.15
    x_out = side * (WIN_X + 0.55)
    # closed, the halves overlap a little past the middle (the right one hangs just behind)
    x_in = side * (WIN_X - 0.05) if not closed else -side * 0.05
    over = SILL_Z + 0.03  # just above the sill top
    verts = []
    for r in range(rows + 1):
        v = r / rows
        row = []
        for c in range(cols + 1):
            u = c / cols
            if not closed:
                # gathered at the tie-back (v ~ 0.55): narrower there
                squeeze = 1 - 0.55 * math.exp(-((v - 0.55) ** 2) / 0.02)
                x = x_out + (x_in - x_out) * u * squeeze
                y = ROD_Y - 0.02 + 0.05 * math.sin(u * math.pi * 3.0) * (1 - 0.4 * v)
                z = top + (bottom - top) * v
            else:
                x = x_out + (x_in - x_out) * u
                fold = 0.04 * math.sin(u * math.pi * 7.0)
                y_rod = ROD_Y - 0.04 + fold + max(side, 0) * 0.012
                z_straight = top + (bottom - top) * v
                # rows 0..7 hang to the sill, row 8 lies over its front edge, 9..12 drop to the floor
                if r <= 7:
                    # the last row stops a little higher, so the fold over the sill edge slopes
                    y_d, z_d = y_rod, top + (over + 0.08 - top) * r / 7
                elif r == 8:
                    y_d, z_d = SILL_FRONT - 0.04 + fold * 0.5, over
                else:
                    y_d, z_d = SILL_FRONT - 0.04 + fold * 0.5, over - 0.08 + (bottom - over + 0.08) * (r - 9) / 3
                # columns past the ends of the sill just hang straight
                w = min(1.0, max(0.0, (WIN_X + 0.12 - abs(x)) / 0.1))
                y = y_rod + (y_d - y_rod) * w
                z = z_straight + (z_d - z_straight) * w
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for r in range(rows):
        for c in range(cols):
            bm.faces.new((verts[r][c], verts[r][c + 1], verts[r + 1][c + 1], verts[r + 1][c]))
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.015)


def curtain(side):
    bm = bmesh.new()
    curtain_shape(bm, side, False)
    closed = bmesh.new()
    curtain_shape(closed, side, True)
    closed.verts.ensure_lookup_table()
    name = f"Curtain_{1 if side < 0 else 2}"
    obj = finish(mesh_obj(name, bm), "Red", name)
    obj.shape_key_add(name="Open")
    key = obj.shape_key_add(name="Closed")
    for i, v in enumerate(closed.verts):
        key.data[i].co = v.co
    closed.free()
    # tie-back: hidden in the game while the curtains are drawn
    top, bottom = WIN_Z1 + 0.2, 0.15
    tz = top + (bottom - top) * 0.55
    xt = side * (WIN_X + 0.4)
    # holdback: an arm from the wall with a gold knob, hidden in the game while the curtains are drawn
    tie = group(f"Toy_Tie_{1 if side < 0 else 2}", (xt, ROD_Y, tz))
    adopt(
        tie,
        cyl((xt, (D1 + ROD_Y) / 2, tz), 0.015, D1 - ROD_Y, "Brass", axis="Y", segs=6),
        cyl((xt, ROD_Y - 0.04, tz), 0.06, 0.04, "Gold", axis="Y", segs=8),
    )


def build_fireplace():
    x0 = -W  # wall
    cy, fw, fd = 0.2, 1.7, 0.55  # centre y, width (along y), depth (along x)
    mantel_z = 1.25
    opening_w, opening_h = 0.8, 0.72
    # stone blocks rows (skipping the opening)
    rows = 7
    rh = mantel_z / rows
    for r in range(rows):
        z = rh * (r + 0.5)
        y = cy - fw / 2
        offset = 0.0 if r % 2 == 0 else 0.15
        widths = []
        acc = -offset
        while acc < fw:
            widths.append(random.uniform(0.22, 0.34))
            acc += widths[-1]
        acc = -offset
        for bw in widths:
            a, b = max(acc, 0), min(acc + bw, fw)
            acc += bw
            if b - a < 0.04:
                continue
            ya, yb = y + a, y + b
            mid = (ya + yb) / 2
            in_opening = abs(mid - cy) < opening_w / 2 and z < opening_h
            if in_opening:
                continue
            jitter = random.uniform(-0.015, 0.015)
            box(
                (x0 + fd / 2 + jitter, mid, z),
                (fd + 0.02, (yb - ya) - 0.02, rh - 0.02),
                random.choice(["Stone", "Stone", "StoneDark"]),
            )
    # firebox back + floor + hearth
    box((x0 + 0.05, cy, opening_h / 2), (0.1, opening_w, opening_h), "Soot")
    box((x0 + fd / 2, cy, 0.02), (fd, opening_w, 0.04), "Soot")
    box((x0 + fd / 2 + 0.25, cy, 0.03), (fd + 0.5, fw + 0.2, 0.06), "StoneDark")
    # arch lintel over the opening
    box((x0 + fd / 2 + 0.01, cy, opening_h + 0.05), (fd + 0.04, opening_w + 0.16, 0.12), "StoneDark")
    # mantel shelf
    box((x0 + fd / 2 + 0.06, cy, mantel_z + 0.05), (fd + 0.2, fw + 0.2, 0.1), "WoodDark")
    # chimney breast above
    box((x0 + 0.2, cy, (mantel_z + H) / 2 + 0.05), (0.4, fw - 0.2, H - mantel_z), "Stone")
    # logs
    for i, (dy, dz, rot) in enumerate(((-0.12, 0.08, 0.15), (0.12, 0.08, -0.12), (0.0, 0.18, 0.05))):
        cyl((x0 + 0.28, cy + dy, dz), 0.06, 0.5, "Wood", axis="Y", segs=6, rot=rot)
    # embers + flames
    cyl((x0 + 0.28, cy, 0.06), 0.22, 0.03, "Ember", segs=7, name="Fire_Embers")
    bm = bmesh.new()
    for dy, h, r in ((-0.12, 0.36, 0.09), (0.02, 0.48, 0.11), (0.14, 0.32, 0.08)):
        geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=r, radius2=0.0, depth=h)
        bmesh.ops.translate(bm, vec=Vector((x0 + 0.28, cy + dy, 0.2 + h / 2)), verts=geom["verts"])
    for dy, h, r in ((-0.05, 0.26, 0.06), (0.09, 0.22, 0.05)):
        geom = bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=r, radius2=0.0, depth=h)
        bmesh.ops.translate(bm, vec=Vector((x0 + 0.34, cy + dy, 0.2 + h / 2)), verts=geom["verts"])
    fire = finish(mesh_obj("Fire", bm), "Fire", "Fire")
    empty("Light_Fire", (x0 + 0.55, cy, 0.45))
    empty("Hit_Fireplace", (x0 + fd / 2 + 0.05, cy, opening_h / 2 + 0.05), (fd / 2 + 0.1, opening_w / 2 + 0.1, opening_h / 2 + 0.1))

    # stockings on the mantel
    for i, dy in enumerate((-0.45, 0.45)):
        sx = x0 + fd + 0.17
        stocking = group(f"Toy_Stocking_{i + 1}", (sx, cy + dy, mantel_z))
        adopt(
            stocking,
            box((sx, cy + dy, mantel_z - 0.15), (0.05, 0.14, 0.26), "Red"),
            box((sx, cy + dy + 0.06, mantel_z - 0.3), (0.05, 0.24, 0.1), "Red"),
            box((sx + 0.005, cy + dy, mantel_z - 0.02), (0.06, 0.17, 0.07), "White"),
        )
        empty(f"Hit_Stocking_{i + 1}", (sx + 0.03, cy + dy + 0.04, mantel_z - 0.17), (0.08, 0.16, 0.2))
    # garland along the mantel front with berries
    gx = x0 + fd + 0.16
    for k in range(15):
        u = k / 14
        y = cy - fw / 2 + u * fw
        z = mantel_z + 0.02 - 0.08 * math.sin(u * math.pi * 3) ** 2
        ico((gx, y, z), 0.055, "Pine")
        if k % 3 == 1:
            ico((gx + 0.04, y, z - 0.02), 0.022, "Red", subdiv=1)
    # candles and a straw ornament on the mantel
    for dy, h in ((-0.6, 0.22), (-0.5, 0.15), (0.6, 0.18)):
        cyl((x0 + fd / 2, cy + dy, mantel_z + 0.1 + h / 2), 0.03, h, "Candle", segs=6)
        cyl((x0 + fd / 2, cy + dy, mantel_z + 0.1 + h + 0.03), 0.015, 0.05, "Flame", segs=4, radius2=0.0)
    # stands on the front of the mantel shelf, clear of the chimney breast (which ends at x0 + 0.4)
    centre = (x0 + fd - 0.02, cy, mantel_z + 0.1 + 0.13 * 1.2)
    adopt(group("Toy_Straw", centre), straw_ornament(centre, 0.13))
    empty("Hit_Straw", centre, (0.17, 0.17, 0.19))


def straw_ornament(center, size):
    """Šiaudinukas: a straw bipyramid with an inner cross – the Lithuanian straw ornament."""
    bm = bmesh.new()
    cx, cy, cz = center
    pts = [(size, 0, 0), (0, size, 0), (-size, 0, 0), (0, -size, 0)]
    top, bottom = (cx, cy, cz + size * 1.2), (cx, cy, cz - size * 1.2)
    for a, b in zip(pts, pts[1:] + pts[:1]):
        pa = Vector((cx + a[0], cy + a[1], cz))
        pb = Vector((cx + b[0], cy + b[1], cz))
        for end in (Vector(top), Vector(bottom), pb):
            straw(bm, pa, end, size * 0.06)
    return finish(mesh_obj("Straw", bm), "Straw")


def straw(bm, a, b, r):
    d = b - a
    geom = bmesh.ops.create_cone(bm, cap_ends=False, segments=4, radius1=r, radius2=r, depth=d.length)
    rot = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix()
    bmesh.ops.rotate(bm, verts=geom["verts"], cent=(0, 0, 0), matrix=rot)
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=geom["verts"])


def build_tree():
    tx, ty = -1.95, 1.65
    cyl((tx, ty, 0.12), 0.22, 0.24, "Red", segs=8, radius2=0.18)  # pot
    cyl((tx, ty, 0.3), 0.05, 0.2, "WoodDark", segs=6)
    tiers = ((0.62, 0.7, 0.55), (0.5, 0.6, 0.95), (0.38, 0.5, 1.3), (0.24, 0.42, 1.62))
    for r, h, z in tiers:
        cyl((tx, ty, z), r, h, "Pine", segs=8, radius2=0.0)
    # star on top
    bm = bmesh.new()
    geom = bmesh.ops.create_icosphere(bm, subdivisions=0, radius=0.09)
    bmesh.ops.scale(bm, vec=(1, 0.5, 1), verts=geom["verts"])
    bmesh.ops.translate(bm, vec=(tx, ty, 1.92), verts=geom["verts"])
    tree = group("Toy_Tree", (tx, ty, 0))
    adopt(tree, finish(mesh_obj("Tree_Star", bm), "Gold", "Tree_Star"))
    # bulbs around the tiers (one mesh per colour, so they can twinkle in turns) + straw ornaments
    mats = ["BulbWarm", "BulbRed", "BulbGreen"]
    bulbs = {m: bmesh.new() for m in mats}
    k = 0
    for r, h, z in tiers:
        n = int(6 + r * 10)
        for i in range(n):
            a = i / n * math.tau + z * 2.1
            rr = r * 0.72
            geom = bmesh.ops.create_icosphere(bulbs[mats[k % 3]], subdivisions=1, radius=0.025)
            centre = (tx + math.cos(a) * rr, ty + math.sin(a) * rr, z - h * 0.18)
            bmesh.ops.translate(bulbs[mats[k % 3]], vec=centre, verts=geom["verts"])
            k += 1
    for m in mats:
        name = "Tree_Bulbs_" + m.removeprefix("Bulb")
        adopt(tree, finish(mesh_obj(name, bulbs[m]), m, name))
    empty("Hit_Tree", (tx, ty, 1.0), (0.62, 0.62, 1.0))
    for (a, z) in ((0.6, 0.62), (2.8, 0.98), (4.4, 1.25), (1.7, 1.35)):
        straw_ornament((tx + math.cos(a) * 0.38, ty + math.sin(a) * 0.38, z), 0.06)
    empty("Light_Tree", (tx + 0.3, ty - 0.4, 1.0))
    # presents
    # presents: outside the lowest tier (radius 0.62), off the hearth (ends at x -1.55) and in
    # front of the drawn curtains (they hang down to y D1 - 0.44)
    for (dx, dy, s, m, rot) in (
        (0.78, -0.35, 0.22, "Red", 0.25),
        (0.55, -0.7, 0.16, "Gold", -0.35),
        (1.05, -0.1, 0.18, "Pine", 0.6),
    ):
        i = ("Red", "Gold", "Pine").index(m) + 1
        present = group(f"Toy_Present_{i}", (tx + dx, ty + dy, 0))
        adopt(
            present,
            box((tx + dx, ty + dy, s / 2), (s, s, s), m, rot_z=rot),
            box((tx + dx, ty + dy, s / 2 + 0.003), (s + 0.01, 0.03, s + 0.01), "White", rot_z=rot),
            box((tx + dx, ty + dy, s / 2 + 0.003), (0.03, s + 0.01, s + 0.01), "White", rot_z=rot),
        )
        empty(f"Hit_Present_{i}", (tx + dx, ty + dy, s / 2), (s / 2 + 0.04, s / 2 + 0.04, s / 2 + 0.04))


def build_desk():
    dx, dy = 1.7, 1.0
    w, d, h = 1.3, 0.75, 0.78
    box((dx, dy, h - 0.03), (w, d, 0.06), "WoodDark")
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((dx + sx * (w / 2 - 0.06), dy + sy * (d / 2 - 0.06), (h - 0.06) / 2), (0.07, 0.07, h - 0.06), "WoodDark")
    box((dx, dy + d / 2 - 0.06, h - 0.2), (w - 0.1, 0.04, 0.22), "Wood")
    # A drawer, closed; the memories slide out kit.py's Desk_Drawer over it (src/room/deskDrawer.ts).
    box((dx, dy - d / 2 + 0.07, h - 0.14), (w - 0.18, 0.03, 0.17), "WoodDark")
    box((dx, dy - d / 2 + 0.05, h - 0.14), (0.56, 0.03, 0.118), "Wood")
    cyl((dx, dy - d / 2 + 0.03, h - 0.14), 0.012, 0.02, "Brass", segs=8, axis="Y")
    # the Grinch's map + note
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=3, y_segments=2, size=1.0)
    for v in bm.verts:
        v.co.x *= 0.3
        v.co.y *= 0.21
        v.co.z = 0.012 * math.sin(v.co.x * 9) + 0.004
    bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(0.18, 3, "Z"))
    bmesh.ops.translate(bm, vec=(dx - 0.12, dy - 0.05, h), verts=bm.verts)
    finish(mesh_obj("Desk_Map", bm), "Parchment", "Desk_Map")
    # map marks: green claw prints + red route crosses
    for (mx, my) in ((-0.2, -0.1), (-0.05, 0.02), (0.1, -0.06), (0.2, 0.08)):
        box((dx - 0.12 + mx, dy - 0.05 + my, h + 0.02), (0.035, 0.035, 0.004), "Pine", rot_z=0.6)
    box((dx + 0.33, dy + 0.12, h + 0.006), (0.16, 0.11, 0.004), "Parchment", rot_z=-0.4)
    box((dx + 0.33, dy + 0.12, h + 0.01), (0.1, 0.01, 0.002), "Pine", rot_z=-0.4)
    empty("Hit_Map", (dx - 0.1, dy - 0.04, h + 0.05), (0.3, 0.26, 0.08))
    # candle + inkpot + quill
    cyl((dx + 0.45, dy - 0.2, h + 0.02), 0.07, 0.03, "Brass", segs=8)
    cyl((dx + 0.45, dy - 0.2, h + 0.14), 0.03, 0.22, "Candle", segs=6)
    flame = group("Toy_DeskFlame", (dx + 0.45, dy - 0.2, h + 0.25))
    adopt(flame, cyl((dx + 0.45, dy - 0.2, h + 0.28), 0.016, 0.06, "Flame", segs=4, radius2=0.0))
    empty("Light_Candle", (dx + 0.45, dy - 0.2, h + 0.38))
    empty("Hit_Candle", (dx + 0.45, dy - 0.2, h + 0.17), (0.09, 0.09, 0.18))
    cyl((dx - 0.48, dy + 0.18, h + 0.04), 0.045, 0.08, "Ink", segs=6)
    quill = group("Toy_Quill", (dx - 0.46, dy + 0.19, h + 0.06))
    adopt(quill, box((dx - 0.44, dy + 0.2, h + 0.12), (0.01, 0.02, 0.22), "White", rot_z=0.3))
    empty("Hit_Quill", (dx - 0.46, dy + 0.19, h + 0.12), (0.08, 0.08, 0.14))
    # stack of letters
    for i in range(4):
        box((dx - 0.42, dy - 0.2, h + 0.01 + i * 0.012), (0.2, 0.13, 0.01), "Parchment", rot_z=0.1 * i - 0.15)


def build_clock():
    cx, cz = 1.85, 2.0
    y = D1 - 0.03
    cyl((cx, y - 0.02, cz), 0.33, 0.06, "WoodDark", axis="Y", segs=12)
    cyl((cx, y - 0.05, cz), 0.28, 0.02, "Parchment", axis="Y", segs=12)
    for i in range(12):
        a = i / 12 * math.tau
        s = 0.035 if i % 3 == 0 else 0.018
        box((cx + math.sin(a) * 0.23, y - 0.065, cz + math.cos(a) * 0.23), (s, 0.006, s), "Ink")
    # pendulum box below
    box((cx, y - 0.03, cz - 0.55), (0.22, 0.06, 0.5), "WoodDark")
    pendulum = group("Toy_Pendulum", (cx, y - 0.07, cz - 0.47))
    adopt(
        pendulum,
        box((cx, y - 0.07, cz - 0.62), (0.03, 0.01, 0.3), "Brass"),
        cyl((cx, y - 0.075, cz - 0.78), 0.06, 0.012, "Brass", axis="Y", segs=10),
    )
    # hands: origin at the centre, pointing up (12 o'clock)
    for name, length, width, dy in (("Clock_Hour", 0.14, 0.03, 0.075), ("Clock_Minute", 0.21, 0.018, 0.082)):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=(width, 0.006, length), verts=bm.verts)
        bmesh.ops.translate(bm, vec=(0, 0, length / 2 - 0.02), verts=bm.verts)
        hand = finish(mesh_obj(name, bm), "Ink", name)
        hand.location = (cx, y - dy, cz)
    cyl((cx, y - 0.09, cz), 0.018, 0.01, "Brass", axis="Y", segs=8)
    empty("Hit_Clock", (cx, y - 0.1, cz - 0.25), (0.35, 0.12, 0.62))


def build_shelf():
    """Small bookshelf on the right wall, near the camera."""
    x = W - 0.18
    y0, y1 = -1.9, -0.6
    for z in (0.02, 0.6, 1.15, 1.7):
        box((x, (y0 + y1) / 2, z + 0.02), (0.34, y1 - y0, 0.04), "Wood")
    for y in (y0, y1):
        box((x, y, 0.88), (0.34, 0.04, 1.76), "Wood")
    colors = ["Red", "Pine", "RedDark", "Wood", "Gold", "Parchment"]
    for z in (0.04, 0.62, 1.17):
        y = y0 + 0.05
        while y < y1 - 0.1:
            bw = random.uniform(0.04, 0.08)
            bh = random.uniform(0.3, 0.42)
            box((x, y + bw / 2, z + 0.02 + bh / 2), (0.24, bw - 0.004, bh), random.choice(colors))
            y += bw
            if random.random() < 0.12:
                y += 0.08


def build():
    global ROOT
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials):
        for block in list(coll):
            coll.remove(block)
    ROOT = bpy.data.objects.new("Room", None)
    bpy.context.scene.collection.objects.link(ROOT)

    build_shell()
    build_window()
    build_fireplace()
    build_tree()
    build_desk()
    build_clock()
    build_shelf()
    empty("Shot_Wide", (0.95, -2.4, 1.6))
    empty("Shot_Target", (-0.4, 1.2, 1.0))


KEEP = ("Fire", "Fire_Embers", "Curtain_1", "Curtain_2", "Clock_Hour", "Clock_Minute", "Desk_Map", "Window_Glass")


def merge_static():
    """Join every static mesh into one object per material: a handful of draw calls."""
    by_mat = {}
    for obj in list(ROOT.children):
        if obj.type != "MESH" or obj.name in KEEP:
            continue
        by_mat.setdefault(obj.data.materials[0].name, []).append(obj)
    for name, objs in by_mat.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        if len(objs) > 1:
            bpy.ops.object.join()
        objs[0].name = f"Static_{name}"


def preview_setup():
    """Camera + lights for previewing in Blender (not exported)."""
    shot = bpy.data.objects["Shot_Wide"].location
    target = bpy.data.objects["Shot_Target"].location
    cam = bpy.data.objects.new("PreviewCam", bpy.data.cameras.new("PreviewCam"))
    cam.data.angle = math.radians(55)
    cam.location = shot
    cam.rotation_euler = (target - shot).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam
    for name, energy, color in (("Light_Fire", 150, (1, 0.6, 0.3)), ("Light_Candle", 15, (1, 0.8, 0.5)), ("Light_Tree", 40, (1, 0.8, 0.5))):
        light = bpy.data.objects.new(f"Preview{name}", bpy.data.lights.new(name, "POINT"))
        light.data.energy = energy
        light.data.color = color
        light.location = bpy.data.objects[name].matrix_world.translation
        bpy.context.scene.collection.objects.link(light)
    moon = bpy.data.objects.new("PreviewMoon", bpy.data.lights.new("Moon", "AREA"))
    moon.data.energy = 120
    moon.data.size = 2
    moon.data.color = (0.6, 0.7, 1.0)
    moon.location = (0, D1 + 0.6, 1.7)
    moon.rotation_euler = (math.radians(90), 0, math.radians(180))
    bpy.context.scene.collection.objects.link(moon)
    world = bpy.context.scene.world or bpy.data.worlds.new("World")
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.025, 0.05, 1)
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5


def export(path):
    merge_static()
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
        export_materials="EXPORT",
    )
    print("EXPORTED", path)


build()
argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
if "--export" in argv:
    export(argv[argv.index("--export") + 1])
else:
    preview_setup()
print("ROOM OK", len(bpy.data.objects), "objects")
