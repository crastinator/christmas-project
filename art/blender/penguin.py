"""The three angry penguins of trukdis #13, facing -Y, on one skeleton; the gift and the sign.

Preview: blender -b --factory-startup -P art/blender/penguin.py -- --render /tmp/penguin.png
"""

import math
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import elf  # noqa: E402
import lowpoly as lp  # noqa: E402
from dog import loft, metres, oval  # noqa: E402

# Name -> coat, belly, how much bigger the head is.
FLOCK = {'Leader': ('night', 'snow', 1), 'Middle': ('ink', 'snow', 1), 'Chick': ('silver', 'paper', 1.2)}
SIDES = (('.L', 1), ('.R', -1))
FEET = 'carrot'

# Pivot (cm) and parent of every bone. Rest axes stay parallel to the model's.
BONES = {
    'Body': ((0, 0, 10), None), 'Head': ((0, 0, 64), 'Body'), 'Beak': ((0, -15, 72), 'Head'),
    'Scarf': ((9, 20, 61), 'Body'), 'HatTip': ((3, 2, 101), 'Head'),
}
for side, s in SIDES:
    BONES['Wing' + side] = ((19*s, 0, 58), 'Body')
    BONES['Foot' + side] = ((10*s, 0, 6), 'Body')
    BONES['Brow' + side] = ((7*s, -17, 84), 'Head')


def body(coat, belly):
    loft('Body', coat, [(0, 1, 4, 13, 12), (0, 1, 12, 21, 19), (0, 1, 26, 25, 23),
                        (0, 1, 42, 23, 21), (0, 1, 56, 17, 16), (0, 0, 67, 12, 12)], 12)
    loft('BodyBelly', belly, [(0, -5, 7, 11, 12), (0, -5.5, 14, 17, 16.5), (0, -6, 27, 19.5, 19.5),
                              (0, -5.5, 42, 17.5, 17.7), (0, -4, 54, 12, 14.5), (0, -2, 63, 7, 11.5)], 12)
    oval('BodyTail', coat, (0, 23, 12), (7, 9, 4))
    for side, s in SIDES:
        loft('Wing' + side, coat, [(18*s, 0, 61, 2, 4), (22*s, 0, 55, 3.4, 7), (26*s, 0, 44, 3.4, 8.5),
                                   (29*s, 0, 31, 2.8, 6.5), (31*s, 0, 22, .8, 2.5)], 8)
        oval('Foot' + side, FEET, (10*s, -7, 3.2), (7.5, 11, 3.1))
        for j in (-1, 0, 1):
            oval('FootToe' + side, FEET, (10*s + 5*j, -17 + 2*abs(j), 2.8), (3, 5.5, 2.6))


def head(name, coat, k):
    """k scales the head about the neck: the chick's is too big for it."""
    made = [oval('HeadSkull', coat if name != 'Chick' else 'iron', (0, -1, 76), (17, 16.5, 16.5))]
    for side, s in SIDES:
        made.append(oval('HeadCheek' + side, 'snow', (6.6*s, -9, 76), (8.8, 10, 10.5)))
        made.append(oval('HeadEye' + side, 'coal', (6.8*s, -18, 78.5), (2.7, 2.4, 3.6)))
        made.append(oval('HeadGlint' + side, 'snow', (6.8*s - .8, -20.2, 80), (.95, .8, .95)))
        if name == 'Leader':
            made.append(oval('HeadGold' + side, 'gold', (14.5*s, -4, 71), (4.2, 6.5, 7)))
        brow = lp.box('Brow' + side, 'coal', (.105, .045, .03), rot=(0, 0, 0))
        brow.location = metres((7*s, -17.5, 83.5))
        brow.rotation_euler.y = -.42*s
        made.append(brow)
    made.append(lp.cone('HeadBeak', FEET, .052, .006, .13, sides=6, rot=(math.pi/2, 0, 0)))
    made[-1].location = metres((0, -16, 74.5))
    made.append(lp.cone('Beak', FEET, .04, .006, .09, sides=6, rot=(math.pi/2, 0, 0)))
    made[-1].location = metres((0, -15.5, 71))
    if name == 'Middle':
        made += hat()
    if name == 'Chick':
        for x, y, z in ((0, 1, 98), (-4, 3, 95), (4, 4, 96)):
            made.append(loft('HeadTuft', 'iron', [(x*.6, 1, 88, 3, 3), (x, y, z, .5, .5)], 5))
    bpy.context.view_layer.update()
    for ob in made:
        for v in ob.data.vertices:
            p = ob.matrix_world @ v.co
            p.z -= .64
            p *= k
            p.z += .64
            v.co = p
        ob.matrix_world.identity()
        ob.location, ob.rotation_euler, ob.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1)


def hat():
    """Santa's hat, too big and askew."""
    return [
        lp.torus('HeadBrim', 'snow', .118, .036, 12, 6, loc=(.015, 0, .88), rot=(.06, .16, 0)),
        loft('HeadHat', 'berry', [(1, 0, 87, 12.5, 12.5), (2, 1, 94, 10.5, 10.5), (4, 2, 102, 6.5, 6.5)], 10),
        loft('HatTip', 'berry', [(3.5, 2, 100, 7, 7), (8, 3, 106, 5, 5), (15, 4, 106, 3, 3)], 8),
        lp.ico('HatTipPom', 'snow', .048, 1, loc=(.18, .04, 1.05)),
    ]


def scarf():
    loft('BodyScarf', 'berry', [(0, 0, 57, 18, 17.5), (0, 0, 60, 20.5, 20), (0, 0, 65, 19, 18.5),
                                (0, 0, 68, 14, 14)], 12)
    loft('BodyStripe', 'gold', [(0, 0, 60.6, 21.6, 21.1), (0, 0, 63.2, 20.9, 20.4)], 12)
    # A torn end down the back.
    end = [(-5, 0), (5, 0), (5.5, -21), (3, -27), (1.2, -21), (-1.5, -29), (-3, -22), (-5.5, -25)]
    lp.prism('Scarf', 'berry', [(x*.01, z*.01) for x, z in end], .028, loc=(.09, .262, .62))


def skin(rig, name, objects):
    for ob in objects:
        part = ob.name.split('.00')[0]
        bone = next(b for b in sorted(BONES, key=len, reverse=True)
                    if part.startswith(b.split('.')[0]) and part.endswith(b[-2:] if '.' in b else ''))
        ob.vertex_groups.new(name=bone).add(list(range(len(ob.data.vertices))), 1, 'REPLACE')
    mesh = lp.join(name, objects)
    mesh.parent = rig
    mesh.modifiers.new('Skin', 'ARMATURE').object = rig


def skeleton():
    data = bpy.data.armatures.new('PenguinRig')
    rig = bpy.data.objects.new('Penguin', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (point, parent) in BONES.items():
        bone = data.edit_bones.new(name)
        bone.head = metres(point)
        bone.tail = bone.head + metres((0, 5, 0))
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    return rig


def gift():
    parts = [
        lp.box('GiftBox', 'presentGreen', (.26, .26, .2)),
        lp.box('GiftBand', 'gold', (.29, .06, .215)),
        lp.box('GiftBand2', 'gold', (.062, .292, .222)),
        oval('GiftBow', 'gold', (-5, 0, 24), (5.5, 3, 3)), oval('GiftBow2', 'gold', (5, 0, 24), (5.5, 3, 3)),
    ]
    bpy.context.view_layer.update()
    lp.join('Gift', parts)


def sign():
    """Origin at the foot of the pole; the text is drawn in the browser (view.ts)."""
    lp.join('Sign', [
        lp.box('Pole', 'woodDark', (.03, .03, .8)),
        lp.box('Board', 'woodLight', (.54, .05, .27), loc=(0, 0, .6)),
    ])


def motion(clip, phase):
    a = phase * math.tau
    wave, beat, bump = math.sin(a), math.sin(2*a), math.sin(phase * math.pi)
    pitch = roll = yaw = lift = 0
    nod = beak = 0
    wing = [8 + 2*wave] * 2
    feet = [0, 0]
    if clip == 'idle':
        lift, nod, yaw = .004*wave, 3*wave, 0
    elif clip == 'walk':
        # A waddle: the weight goes from foot to foot.
        roll, yaw, pitch = 11*wave, 7*math.cos(a), 6
        lift = .018 * abs(math.cos(a))
        nod = -4 + 3*beat
        wing = [26 + 12*wave, 26 - 12*wave]
        feet = [-24*max(0, wave) - 6, -24*max(0, -wave) - 6]
    elif clip == 'ready':
        # Belly down over the ice, paddling with the feet, shaking with impatience.
        pitch, lift, nod = 38, .06, -34
        roll = 4*math.sin(3*a)
        wing = [62 + 12*beat] * 2
        feet = [-38 + 26*beat, -38 - 26*beat]
    elif clip == 'slide':
        # On the belly, flippers back.
        pitch, lift, nod, roll = 84, .15, -62, 5*wave
        wing = [38 + 7*wave, 38 - 7*wave]
        feet = [62 + 8*beat, 62 - 8*beat]
    elif clip == 'windup':
        pitch, nod, beak = -20*phase, -16*phase, 16*phase
        wing = [10 + 58*phase] * 2
        feet = [20*phase] * 2
    elif clip == 'peck':
        k = 1 - phase
        pitch, lift, nod, beak = 38*k*k, .025*k, 30*k, 10*k
        wing = [68*k + 8] * 2
        feet = [-38*k*k] * 2
    elif clip == 'cry':
        # Head thrown back, beak open.
        pitch, nod, beak = -9*bump, -30*bump, (26 + 8*math.sin(6*a))*bump
        wing = [8 + 60*bump + 10*math.sin(4*a)*bump] * 2
        feet = [9*bump] * 2
    elif clip == 'happy':
        lift, roll = .13*abs(wave), 7*wave
        nod, beak = -12, 14*abs(wave)
        wing = [62 + 42*abs(wave)] * 2
        feet = [16*abs(wave)] * 2
    poses = {
        'Body': dict(rot=(pitch, roll, yaw), loc=(0, 0, lift)),
        'Head': dict(rot=(nod, -roll*.7, -yaw*.8)),
        'Beak': dict(rot=(beak, 0, 0)),
        'Scarf': dict(rot=(-(4 + max(0, pitch)*.12 + 5*abs(wave)), 6*wave, 0)),
        'HatTip': dict(rot=(5*wave, 9*beat, 0)),
    }
    for i, (side, s) in enumerate(SIDES):
        poses['Wing' + side] = dict(rot=(0, -s*wing[i], 0))
        poses['Foot' + side] = dict(rot=(feet[i] - (pitch if clip == 'walk' else 0), 0, 0))
    return poses


CLIPS = {'idle': 48, 'walk': 16, 'ready': 12, 'slide': 24, 'windup': 12, 'peck': 8, 'cry': 24, 'happy': 16}


def build():
    lp.clear_scene()
    rig = skeleton()
    for name, (coat, belly, k) in FLOCK.items():
        before = set(bpy.context.scene.objects)
        body(coat, belly)
        head(name, coat, k)
        if name == 'Leader':
            scarf()
        bpy.context.view_layer.update()
        skin(rig, name, [o for o in bpy.context.scene.objects if o not in before])
    gift()
    sign()
    bpy.context.scene.render.fps = elf.FPS
    for clip, length in CLIPS.items():
        elf.action(rig, clip, [(i + 1, motion(clip, i/length)) for i in range(length + 1)])
    return rig


def render(rig, path):
    """A sheet: every clip in the middle of its motion, one column each, three looks deep."""
    scene = bpy.context.scene
    bodies = {n: bpy.data.objects[n] for n in FLOCK}
    for n in ('Gift', 'Sign'):
        bpy.data.objects[n].location = (-1.1 if n == 'Gift' else -1.9, 0, 0)
    shots = []
    for col, (clip, length) in enumerate(CLIPS.items()):
        rig.animation_data.action = bpy.data.actions[clip]
        rig.animation_data.action_slot = rig.animation_data.action.slots[0]
        scene.frame_set(1 + round(length * (.85 if clip == 'windup' else .1 if clip == 'peck' else .3)))
        deps = bpy.context.evaluated_depsgraph_get()
        for row, (n, ob) in enumerate(bodies.items()):
            mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
            copy = bpy.data.objects.new('Shot', mesh)
            copy.location = (col*.95, 0, -row*1.35)
            copy.rotation_euler.z = [.45, -.5, .9][row]
            shots.append(copy)
    for ob in bodies.values():
        ob.hide_render = True
    for ob in shots:
        scene.collection.objects.link(ob)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam'))
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = 10.2
    cam.location, cam.rotation_euler = (2.5, -20, 4.9), (math.radians(74), 0, 0)
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    for m in bpy.data.materials:
        m.diffuse_color = m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value
    scene.render.resolution_x, scene.render.resolution_y = 1900, 950
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    penguin = build()
    if '--render' in sys.argv:
        render(penguin, sys.argv[sys.argv.index('--render') + 1])
    if '--export' in sys.argv:
        elf.export(sys.argv[sys.argv.index('--export') + 1])
