"""Šiaudinukas, the elf: low-poly, rigid-skinned to a small armature, with animations.

Run headless (then compress with scripts/optimize-models.ts):
    blender -b --factory-startup --python art/blender/elf.py -- --export /tmp/elf.glb

Animations (glTF clips): idle, walk, interact, land, carry, carry_idle.
The lantern glass uses the material "warm_glow"; the game brightens it with every shard.
Height ~1.2 m with the hat; faces -y (+z in three.js).
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lowpoly as lp  # noqa: E402

FPS = 24

# Bone layout: name -> (head, tail, parent)
BONES = {
    "root": ((0, 0, 0), (0, 0.2, 0), None),
    "hips": ((0, 0, 0.34), (0, 0, 0.46), "root"),
    "spine": ((0, 0, 0.46), (0, 0, 0.72), "hips"),
    "head": ((0, 0, 0.74), (0, 0, 0.98), "spine"),
    "hat": ((0, 0.02, 0.98), (0, 0.12, 1.4), "head"),
    "arm.L": ((0.2, 0, 0.68), (0.25, 0, 0.36), "spine"),
    "arm.R": ((-0.2, 0, 0.68), (-0.25, 0, 0.36), "spine"),
    "leg.L": ((0.09, 0, 0.36), (0.09, 0, 0.04), "hips"),
    "LeftBoot": ((0.09, 0, 0.05), (0.09, -0.1, 0.05), "leg.L"),
    "leg.R": ((-0.09, 0, 0.36), (-0.09, 0, 0.04), "hips"),
}


def boot(x, name):
    return [
        lp.box(f"boot{name}", "woodDark", (0.11, 0.2, 0.1), loc=(x, -0.03, 0.0)),
        lp.cone(f"toe{name}", "woodDark", 0.04, 0.0, 0.1, sides=4, loc=(x, -0.13, 0.05),
                rot=(math.radians(-70), 0, 0)),
    ]


def body_parts():
    rng = lp.rng_for("elf")
    p = {}
    p["spine"] = [
        lp.lathe("tunic", "elfGreen", [(0.21, 0.3), (0.23, 0.36), (0.2, 0.5), (0.16, 0.66),
                                       (0.12, 0.74)], sides=9),
        lp.lathe("belt", "woodDark", [(0.215, 0.4), (0.21, 0.46)], sides=9, cap=False),
        lp.box("buckle", "gold", (0.08, 0.03, 0.07), loc=(0, -0.21, 0.4)),
        lp.torus("collar", "snow", 0.12, 0.045, 9, 4, loc=(0, 0, 0.73)),
        # Straw ornament badge on the chest: his name.
        lp.ico("badge", "straw", 0.04, 0, loc=(0.08, -0.17, 0.6), scale=(0.8, 0.5, 1.4)),
    ]
    p["head"] = [
        lp.ico("face", "skin", 0.17, 1, loc=(0, 0, 0.87), scale=(1.0, 0.95, 1.0), rng=rng,
               jit=0.01),
        lp.ico("nose", "skin", 0.04, 0, loc=(0, -0.17, 0.86)),
        lp.uvsphere("eyeL", "coal", 0.022, 6, 4, loc=(0.06, -0.15, 0.9)),
        lp.uvsphere("eyeR", "coal", 0.022, 6, 4, loc=(-0.06, -0.15, 0.9)),
        lp.uvsphere("cheekL", "berry", 0.03, 5, 3, loc=(0.1, -0.13, 0.84), scale=(1, 0.4, 0.7)),
        lp.uvsphere("cheekR", "berry", 0.03, 5, 3, loc=(-0.1, -0.13, 0.84), scale=(1, 0.4, 0.7)),
        lp.cone("earL", "skin", 0.05, 0.0, 0.16, sides=4, loc=(0.15, 0.0, 0.88),
                rot=(0, math.radians(70), 0)),
        lp.cone("earR", "skin", 0.05, 0.0, 0.16, sides=4, loc=(-0.15, 0.0, 0.88),
                rot=(0, math.radians(-70), 0)),
        lp.torus("brim", "snow", 0.17, 0.05, 10, 4, loc=(0, 0.01, 0.98)),
    ]
    p["hat"] = [
        lp.cone("hat1", "berry", 0.18, 0.11, 0.2, sides=9, loc=(0, 0.01, 0.98),
                rot=(math.radians(-8), 0, 0)),
        lp.cone("hat2", "berry", 0.115, 0.05, 0.22, sides=8, loc=(0, 0.03, 1.165),
                rot=(math.radians(-22), 0, 0)),
        lp.cone("hat3", "berry", 0.055, 0.015, 0.16, sides=6, loc=(0, 0.11, 1.36),
                rot=(math.radians(-55), 0, 0)),
        lp.ico("pompom", "snow", 0.06, 1, loc=(0, 0.24, 1.45)),
    ]
    for side, s in (("L", 1), ("R", -1)):
        x = 0.2 * s
        p[f"arm.{side}"] = [
            lp.cone(f"sleeve{side}", "elfGreen", 0.06, 0.05, 0.27, sides=6, loc=(x, 0, 0.42),
                    rot=(0, 0, 0)),
            lp.torus(f"cuff{side}", "snow", 0.055, 0.02, 7, 3, loc=(x * 1.12, 0, 0.42)),
            lp.ico(f"mitt{side}", "berry", 0.06, 1, loc=(x * 1.12, 0, 0.36)),
        ]
        p[f"leg.{side}"] = [
            lp.cone(f"leg{side}", "elfGreenDark", 0.06, 0.055, 0.26, sides=6,
                    loc=(0.09 * s, 0, 0.1)),
        ]
        if side == "L":
            p["LeftBoot"] = boot(.09, side)
            p["leg.L"] += [
                # Ends 16 mm below the boot's top; the thinner ankle joins it to the leg from inside.
                lp.box("sock", "snow", (.08, .166, .075), loc=(.09, -.03, .009)),
                lp.box("ankle", "snow", (.06, .06, .08), loc=(.09, 0, .05)),
                # Rings stand 1 cm proud of the sock and 5 mm inside the boot's sides (no shared planes).
                lp.box("stripe", "berry", (.1, .035, .03), loc=(.09, -.065, .03)),
                lp.box("stripe2", "berry", (.1, .035, .03), loc=(.09, .02, .03)),
            ]
        else:
            p["leg.R"] += boot(-.09, side)
    # The lantern hangs from the right mitten.
    p["arm.R"] += [
        lp.box("l_handle", "iron", (0.02, 0.02, 0.08), loc=(-0.25, -0.02, 0.27)),
        lp.cone("l_top", "iron", 0.07, 0.02, 0.05, sides=4, loc=(-0.25, -0.02, 0.24),
                rot=(0, 0, math.pi / 4)),
        lp.box("l_glass", "warm_glow", (0.09, 0.09, 0.11), loc=(-0.25, -0.02, 0.13)),
        lp.box("l_base", "iron", (0.12, 0.12, 0.025), loc=(-0.25, -0.02, 0.11)),
    ]
    return p


def build():
    lp.clear_scene()
    arm_data = bpy.data.armatures.new("ElfRig")
    rig = bpy.data.objects.new("Elf", arm_data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, par) in BONES.items():
        b = arm_data.edit_bones.new(name)
        b.head = head
        b.tail = tail
        b.roll = 0
        if par:
            b.parent = arm_data.edit_bones[par]
    bpy.ops.object.mode_set(mode="OBJECT")

    meshes = []
    for bone, objs in body_parts().items():
        part = lp.join(f"part_{bone}", objs)
        vg = part.vertex_groups.new(name=bone)
        vg.add([v.index for v in part.data.vertices], 1.0, "REPLACE")
        meshes.append(part)
    mesh = lp.join("Elf_Mesh", meshes)
    mesh.parent = rig
    mod = mesh.modifiers.new("Armature", "ARMATURE")
    mod.object = rig
    return rig


def key(rig, frame, poses):
    """poses: bone -> dict(rot=(x, y, z) degrees, loc=(x, y, z))."""
    for bone, p in poses.items():
        pb = rig.pose.bones[bone]
        pb.rotation_mode = "XYZ"
        pb.rotation_euler = tuple(math.radians(a) for a in p.get("rot", (0, 0, 0)))
        pb.location = p.get("loc", (0, 0, 0))
        pb.keyframe_insert("rotation_euler", frame=frame)
        pb.keyframe_insert("location", frame=frame)


REST = {b: {} for b in BONES}


def pose(**overrides):
    out = {b: {} for b in BONES}
    for k, v in overrides.items():
        out[k.replace("_", ".")] = v
    return out


def action(rig, name, frames):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    rig.animation_data_create()
    rig.animation_data.action = act
    for frame, poses in frames:
        key(rig, frame, poses)
    rig.animation_data.action = None
    return act


def walk_frames(arms_forward=False, length=16, swing=32):
    frames = []
    for k in range(5):
        f = k * length // 4
        ph = k / 4 * math.tau
        s = math.sin(ph)
        bob = abs(math.cos(ph)) * 0.04
        arm = (-75, 0, 0) if arms_forward else (s * swing, 0, 0)
        armR = (-75, 0, 0) if arms_forward else (-s * swing, 0, 0)
        frames.append((f, pose(
            hips={"loc": (0, bob, 0)},
            spine={"rot": (4, s * 6, 0)},
            head={"rot": (-3, -s * 4, 0)},
            hat={"rot": (8 - bob * 100, 0, s * 8)},
            leg_L={"rot": (-s * swing, 0, 0)},
            leg_R={"rot": (s * swing, 0, 0)},
            arm_L={"rot": arm},
            arm_R={"rot": armR},
        )))
    return frames


def idle_frames(arms_forward=False):
    frames = []
    for k in range(5):
        f = k * 12
        s = math.sin(k / 4 * math.tau)
        arm = (-75, 0, 0) if arms_forward else (s * 3, 0, 4)
        armR = (-75, 0, 0) if arms_forward else (-s * 3, 0, -4)
        frames.append((f, pose(
            hips={"loc": (0, s * 0.008, 0)},
            spine={"rot": (s * 2, 0, 0)},
            head={"rot": (s * 3, 0, s * 4)},
            hat={"rot": (s * 6, 0, -s * 8)},
            arm_L={"rot": arm},
            arm_R={"rot": armR},
        )))
    return frames


def build_actions(rig):
    action(rig, "idle", idle_frames())
    action(rig, "walk", walk_frames())
    action(rig, "carry", walk_frames(arms_forward=True, swing=26))
    action(rig, "carry_idle", idle_frames(arms_forward=True))
    action(rig, "interact", [
        (0, pose()),
        (5, pose(arm_R={"rot": (-130, 0, -10)}, spine={"rot": (-6, 0, 0)},
                 head={"rot": (-10, 0, 0)}, hat={"rot": (-12, 0, 0)})),
        (10, pose(arm_R={"rot": (-140, 0, -10)}, spine={"rot": (-8, 0, 0)},
                  head={"rot": (-12, 0, 0)}, hat={"rot": (6, 0, 0)})),
        (15, pose(arm_R={"rot": (-60, 0, 0)}, spine={"rot": (-2, 0, 0)})),
        (18, pose()),
    ])
    action(rig, "land", [
        (0, pose(hips={"loc": (0, 0.0, 0)}, arm_L={"rot": (0, 0, 60)},
                 arm_R={"rot": (0, 0, -60)}, hat={"rot": (-30, 0, 0)})),
        (3, pose(hips={"loc": (0, -0.13, 0)}, spine={"rot": (18, 0, 0)},
                 head={"rot": (10, 0, 0)}, arm_L={"rot": (-20, 0, 45)},
                 arm_R={"rot": (-20, 0, -45)}, leg_L={"rot": (-20, 0, 0)},
                 leg_R={"rot": (-20, 0, 0)}, hat={"rot": (35, 0, 0)})),
        (8, pose(hips={"loc": (0, 0.03, 0)}, spine={"rot": (-6, 0, 0)},
                 arm_L={"rot": (0, 0, 25)}, arm_R={"rot": (0, 0, -25)},
                 hat={"rot": (-15, 0, 0)})),
        (12, pose(hat={"rot": (5, 0, 0)})),
    ])


def export(path):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_yup=True,
        export_normals=False,
        export_texcoords=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=True,
        export_animation_mode="ACTIONS",
        export_force_sampling=True,
        export_frame_step=1,
        export_def_bones=False,
        export_skins=True,
        export_materials="EXPORT",
    )
    print("EXPORTED", path)


if __name__ == "__main__":
    bpy.context.scene.render.fps = FPS
    rig = build()
    build_actions(rig)
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--export" in argv:
        export(argv[argv.index("--export") + 1])
    print("ELF OK", [a.name for a in bpy.data.actions])
