"""Shared helpers for the low-poly, flat-shaded models (kit.py, elf.py).

Colours come from src/render/palette.ts, so the game and the models use one palette.
Material names are palette keys; a "_glow" suffix makes the material emissive (the game turns
windows, lamps and the shard on and off by these names).

Blender axes: x right, -y front (towards the viewer), z up. glTF export converts to three.js
(x, z, -y), so "front" becomes +z in the game.
"""

import math
import random
import re
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]


def load_palette():
    text = (ROOT / "src" / "render" / "palette.ts").read_text(encoding="utf-8")
    return {k: int(v, 16) for k, v in re.findall(r"(\w+): 0x([0-9a-fA-F]{6})", text)}


PALETTE = load_palette()


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(h):
    return tuple(srgb_to_linear(((h >> s) & 0xFF) / 255) for s in (16, 8, 0)) + (1.0,)


ROUGH = {"brass": (0.35, 0.8), "gold": (0.35, 0.75), "bronze": (0.4, 0.7), "silver": (0.3, 0.8),
         "iron": (0.6, 0.5), "ice": (0.15, 0.0)}


def mat(name):
    """Material for a palette key; 'key_glow' is emissive in that colour."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    key = name[:-5] if name.endswith("_glow") else name
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    col = hex_rgba(PALETTE[key])
    bsdf.inputs["Base Color"].default_value = col
    rough, metal = ROUGH.get(key, (0.85, 0.0))
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if name.endswith("_glow"):
        bsdf.inputs["Emission Color"].default_value = col
        bsdf.inputs["Emission Strength"].default_value = 2.0
    return m


def new_object(name, bm, material):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(mat(material))
    return ob


def transform(bm, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    m = (Matrix.Translation(Vector(loc))
         @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y")
         @ Matrix.Rotation(rot[0], 4, "X")
         @ Matrix.Diagonal(Vector((*scale, 1))))
    bmesh.ops.transform(bm, matrix=m, verts=bm.verts)


def jitter(bm, amount, rng, keep_bottom=True):
    for v in bm.verts:
        if keep_bottom and v.co.z < 1e-4:
            continue
        v.co += Vector((rng.uniform(-amount, amount), rng.uniform(-amount, amount),
                        rng.uniform(-amount, amount) * 0.5))


def cone(name, material, r1, r2, h, sides=7, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1),
         rng=None, jit=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=sides,
                          radius1=r1, radius2=r2, depth=h)
    transform(bm, loc=(0, 0, h / 2))
    if rng and jit:
        jitter(bm, jit, rng)
    transform(bm, loc, rot, scale)
    return new_object(name, bm, material)


def box(name, material, size, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Box standing on its base: size = (x, y, z), loc = centre of the bottom face."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    transform(bm, loc=(0, 0, 0.5))
    transform(bm, scale=size)
    transform(bm, loc=loc, rot=rot)
    return new_object(name, bm, material)


def ico(name, material, r, subdiv=1, loc=(0, 0, 0), scale=(1, 1, 1), rng=None, jit=0.0):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=r)
    if rng and jit:
        jitter(bm, jit, rng, keep_bottom=False)
    transform(bm, loc, (0, 0, 0), scale)
    return new_object(name, bm, material)


def uvsphere(name, material, r, seg=8, rings=5, loc=(0, 0, 0), scale=(1, 1, 1)):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    transform(bm, loc, (0, 0, 0), scale)
    return new_object(name, bm, material)


def torus(name, material, R, r, seg=12, sides=5, loc=(0, 0, 0), rot=(0, 0, 0)):
    bm = bmesh.new()
    verts = []
    for i in range(seg):
        a = i / seg * math.tau
        ring = []
        for j in range(sides):
            b = j / sides * math.tau
            d = R + r * math.cos(b)
            ring.append(bm.verts.new((d * math.cos(a), d * math.sin(a), r * math.sin(b))))
        verts.append(ring)
    for i in range(seg):
        for j in range(sides):
            a, b = verts[i], verts[(i + 1) % seg]
            bm.faces.new((a[j], b[j], b[(j + 1) % sides], a[(j + 1) % sides]))
    transform(bm, loc, rot)
    return new_object(name, bm, material)


def lathe(name, material, profile, sides=10, loc=(0, 0, 0), rot=(0, 0, 0), cap=True):
    """profile: [(radius, z), ...] bottom to top."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(sides):
            a = i / sides * math.tau
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap:
        if profile[0][0] > 1e-4:
            bm.faces.new(list(reversed(rings[0])))
        if profile[-1][0] > 1e-4:
            bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    transform(bm, loc, rot)
    return new_object(name, bm, material)


def prism(name, material, points, h, loc=(0, 0, 0), rot=(0, 0, 0)):
    """Extrudes a 2D polygon (x, z) along y by h (centred): gables, signs."""
    bm = bmesh.new()
    front = [bm.verts.new((x, -h / 2, z)) for x, z in points]
    back = [bm.verts.new((x, h / 2, z)) for x, z in points]
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    n = len(points)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[j], front[i], back[i], back[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    transform(bm, loc, rot)
    return new_object(name, bm, material)


def join(name, objects):
    """Joins objects (keeping their materials) into one object called name."""
    objects = [o for o in objects if o]
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    # Merge duplicate material slots created by joining.
    return ob


def transform_object(ob, loc):
    """Moves an object's mesh, leaving its origin where it is."""
    for v in ob.data.vertices:
        v.co += Vector(loc)


def set_origin_bottom(ob):
    """Origin at the centre of the footprint, on the ground (z = min)."""
    me = ob.data
    zs = [v.co.z for v in me.vertices]
    if not zs:
        return
    zmin = min(zs)
    for v in me.vertices:
        v.co.z -= zmin
    ob.location.z += zmin


def parent(child, par, keep=True):
    child.parent = par
    if keep:
        child.matrix_parent_inverse = par.matrix_world.inverted()


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def rng_for(name):
    return random.Random(f"supurtytos-{name}")
