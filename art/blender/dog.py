"""Dog model, facing -Y. Preview: blender -b --factory-startup -P art/blender/dog.py"""

import math
import sys
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import elf  # noqa: E402
import lowpoly as lp  # noqa: E402

COAT = 'bronze'
CREAM = 'paper'
EAR = 'woodDark'


def metres(point):
    return Vector(point) * 0.01


def oval(name, color, centre, radii, tilt=0):
    ob = lp.uvsphere(name, color, 1, 8, 5, scale=metres(radii))
    ob.location = metres(centre)
    ob.rotation_euler.y = tilt
    return ob


def loft(name, color, sections, sides=10, *, axis='Z', tip=None):
    """Elliptical sections in cm: x, y, z, half width, half depth, optional pitch."""
    bm = bmesh.new()
    prev = None
    for i, (x, y, z, width, depth, *pitch) in enumerate(sections):
        angle = pitch[0] if pitch else (math.pi / 2 if axis == 'Y' else 0)
        ring = []
        for j in range(sides):
            a = math.tau * j / sides
            d = depth * math.sin(a)
            ring.append(bm.verts.new(metres((x + width * math.cos(a),
                                             y + d * math.cos(angle), z + d * math.sin(angle)))))
        if prev is None:
            bm.faces.new(ring)
        else:
            for j in range(sides):
                face = bm.faces.new((prev[j-1], prev[j], ring[j], ring[j-1]))
                if tip and i >= tip:
                    face.material_index = 1
        prev = ring
    bm.faces.new(prev).material_index = int(bool(tip))
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    ob = lp.new_object(name, bm, color)
    if tip:
        ob.data.materials.append(lp.mat(CREAM))
    return ob


def legs(side, s):
    for front in (True, False):
        x = s * (8.5 if front else 9)
        y = -18 if front else 21
        name = ('Front' if front else 'Hind') + side
        # The rear knee points forward and the hock angles back.
        profile = ([(0, 5, 3.2, 3.6), (0, 14, 3.7, 4), (2, 23, 4.5, 5),
                    (0, 31, 6, 8), (0, 39, 4, 5)] if front else
                   [(1, 5, 3, 3.6), (5, 14, 4, 4), (-2, 22, 5, 6),
                    (-1, 30, 6.5, 10), (0, 37, 6, 9), (0, 42, 3, 5)])
        loft(name, COAT, [(x, y + dy, z, w, d) for dy, z, w, d in profile], 8)
        loft('Sock' + name, CREAM, [(x, y - 1, 0, 4.6, 5), (x, y - 1, 3, 5.2, 5.8),
                                   (x, y + (0 if front else 1.5), 6, 4.3, 4.8),
                                   (x, y + (0 if front else 3.2), 10, 4.6, 5)], 8)
        for j in (-1, 0, 1):
            oval('Toe' + name, CREAM, (x + 2.8*j, y - 6 + abs(j), 2.3), (2.1, 3, 2.4))


def head():
    loft('Skull', COAT, [(0, -31, 46, 8, 8), (0, -32, 50, 14, 12),
                         (0, -31, 56, 16, 15), (0, -30, 64, 15, 14),
                         (0, -29, 70, 11, 10), (0, -29, 72, 6, 5)], 12)
    loft('Blaze', CREAM, [(0, -45, 54, 4, 2), (0, -44, 60, 2, 1.8),
                          (0, -42, 66, 1.4, 1.5), (0, -37, 70, .5, 1)])
    for side, s in (('.L', 1), ('.R', -1)):
        loft('Ear' + side, EAR, [(18*s, -29, 46, 1, 2), (19*s, -29, 49, 3.5, 6),
                                 (19*s, -29, 57, 4, 8.5), (16*s, -29, 65, 5, 8),
                                 (12*s, -29, 69, 3.5, 5)], 8)
        oval('Eye' + side, 'coal', (7.2*s, -42.4, 60), (3, 2.5, 3.6))
        oval('Glint' + side, 'snow', (7.2*s - .6, -44.5, 61.3), (.88, .75, .88))
        oval('Brow' + side, 'warm', (7.5*s, -41.2, 65), (3.3, 1.5, 1.25), .23*s)
        loft('Whiskers' + side, CREAM, [(4*s, -42, 49, 4, 3), (4*s, -45, 52, 6, 6),
                                        (3*s, -46, 55, 6, 6), (2*s, -45, 57, 4, 4)], 8)
        loft('Cheek' + side, COAT, [(15*s, -30, 46, .6, 1), (12*s, -34, 51, 4, 6),
                                    (11*s, -33, 56, 3, 5)], 6)
    loft('Nose', 'coal', [(0, -51, 53, 2, 2), (0, -51, 56, 5, 3.6),
                          (0, -50, 58.5, 4, 3)], 8)
    oval('Jaw', CREAM, (0, -43, 46.5), (7, 6.5, 3.5))
    oval('Mouth', 'coal', (0, -45, 48.5), (8, 5.5, 3.5))
    loft('Tongue', 'berry', [(0, -51, 43, 1.6, .7), (0, -51, 44.5, 3, 1.2),
                             (0, -50, 48, 3.4, 1.5), (0, -46, 49.5, 3, 1.5)], 8)
    for s in (-1, 1):
        loft('Tuft', COAT, [(s*2, -30, 69, 4, 4), (s*3, -29, 72, 3, 3),
                            (s*5, -26, 75+s, .4, .4)], 6)


def build():
    loft('Body', COAT, [(0, -30, 33, 7, 9), (0, -21, 33, 14, 15), (0, -10, 33, 14, 14),
                        (0, 6, 34, 11, 10), (0, 20, 33, 13, 12), (0, 28, 33, 10, 10),
                        (0, 31, 34, 6, 6)], 12, axis='Y')
    loft('Neck', COAT, [(0, -20, 33, 13, 13), (0, -24, 44, 12, 12), (0, -29, 55, 11, 11)])
    loft('Bib', CREAM, [(0, -30, 19, 1, 1), (0, -28, 27, 8, 6),
                        (0, -27, 35, 11, 9), (0, -26, 43, 10, 9)])
    loft('Collar', 'berry', [(0, -24, 39, 13.5, 13.5, .28), (0, -26, 45, 13.5, 13.5, .28)], 14)
    lp.torus('Loop', 'gold', .021, .007, 10, 5, loc=(0, -.373, .345), rot=(math.pi/2, 0, 0))
    lp.box('Tag', 'gold', (.092, .021, .038), loc=(0, -.378, .289))
    for side, s in (('.L', 1), ('.R', -1)):
        for z in (29, 32.5):
            oval('Tag' + side, 'gold', (4.6*s, -37.8, z), (2, 1.3, 2))
        legs(side, s)
    loft('Tail', COAT, [(0, 24, 37, 4, 4, -.95), (0, 34, 40, 4, 5, -1),
                        (0, 41, 47, 6, 7, -.52), (0, 43, 56, 6, 7, .05),
                        (0, 40, 63, 5, 5, .59), (0, 32, 68, 3, 3, 1.05),
                        (0, 26, 69, .4, .4, 1.4)], 8, tip=5)
    head()


def skeleton():
    # Parallel rest axes keep the angles in the clips in model space.
    pivots = {
        'Chest': ((0, -17, 33), None), 'Head': ((0, -25, 45), 'Chest'),
        'Jaw': ((0, -38, 49), 'Head'), 'Tail': ((0, 26, 37), 'Chest'),
        'Tip': ((0, 43, 56), 'Tail'), 'Tag': ((0, -37, 34), 'Chest'),
    }
    for side, s in (('.L', 1), ('.R', -1)):
        pivots['Ear' + side] = ((14*s, -29, 65), 'Head')
        for leg, y in (('Front', -18), ('Hind', 21)):
            pivots[leg + side] = ((9*s, y, 34), 'Chest')
            pivots['Paw' + leg + side] = ((9*s, y, 15), leg + side)
    data = bpy.data.armatures.new('DogRig')
    rig = bpy.data.objects.new('Dog', data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode='EDIT')
    for name, (point, parent) in pivots.items():
        bone = data.edit_bones.new(name)
        bone.head = metres(point)
        bone.tail = bone.head + Vector((0, .05, 0))
        if parent:
            bone.parent = data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    objects = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in objects:
        name = o.name
        if name.startswith(('Body', 'Neck', 'Bib', 'Collar', 'Loop')):
            bone = 'Chest'
        elif name.startswith(('Tag', 'Tail', 'Ear', 'Front', 'Hind', 'Sock', 'Toe')):
            bone = name.removeprefix('Sock').removeprefix('Toe').split('.0')[0]
            if bone.startswith('Tag'):
                bone = 'Tag'
        else:
            bone = 'Jaw' if name in ('Jaw', 'Tongue', 'Mouth') else 'Head'
        group = o.vertex_groups.new(name=bone)
        joint = ('Paw' + bone if bone.startswith(('Front', 'Hind')) else
                 'Tip' if bone == 'Tail' else None)
        if not joint:
            group.add(list(range(len(o.data.vertices))), 1, 'REPLACE')
            continue
        distal = o.vertex_groups.new(name=joint)
        for v in o.data.vertices:
            z = (o.matrix_world @ v.co).z
            share = (z - .48) / .16 if joint == 'Tip' else (.22 - z) / .12
            w = min(1, max(0, share))
            group.add([v.index], 1-w, 'REPLACE')
            distal.add([v.index], w, 'REPLACE')
    mesh = lp.join('DogMesh', objects)
    mesh.parent = rig
    mesh.modifiers.new('Skin', 'ARMATURE').object = rig
    return rig


def motion(clip, phase):
    a = phase * math.tau
    wave = math.sin(a)
    beat = math.sin(a * 2)
    stride = {'walk': 27, 'sniff': 24, 'run': 46}.get(clip, 0)
    sit = clip == 'sit'
    crouch = clip == 'ready'
    happy = clip == 'happy'
    reach = math.sin(phase * math.pi) ** 2 if clip in ('grab', 'drop') else 0
    # The playful hop before running off with the boot: nose up, front paws tucked.
    lift = math.sin(phase * math.pi) if clip == 'hop' else 0
    pitch = -28 if sit else 12 if crouch else -12 * lift
    bounce = (.012 * beat if stride else .004 * wave) + (.055 * abs(wave) if happy else 0)
    poses = {
        'Chest': dict(rot=(pitch, 0, 0), loc=(0, 0, bounce - .05*crouch - .09*reach + .1*lift)),
        'Head': dict(rot=((43 + 4*beat if clip == 'sniff' else 3*wave) + 52*reach - pitch*.7,
                          wave * (10 if happy else 3), wave * (22 if sit else 6))),
        'Jaw': dict(rot=(5 + wave*4 + 14*reach, 0, 0)),
        'Tail': dict(rot=(6*beat, wave*(36 if happy else 18), wave*8)),
        'Tip': dict(rot=(8*wave, 13*math.cos(a), 0)),
        'Tag': dict(rot=(abs(beat)*14, wave*10, 0)),
    }
    for side, s in (('.L', 1), ('.R', -1)):
        poses['Ear' + side] = dict(rot=(stride*.35 + 8*beat, -s*(6 + 7*beat), 0))
        for leg, sign in (('Front', 1), ('Hind', -1)):
            swing = s * sign * wave
            fold = max(0, s * sign * math.cos(a))
            angle = stride*swing - pitch + (35 if leg == 'Front' else -30) * lift
            if sit and leg == 'Hind':
                angle = -55
            poses[leg + side] = dict(rot=(angle, 0, 0))
            poses['Paw' + leg + side] = dict(rot=(stride*.65*fold if not sit else 0, 0, 0))
    return poses


if __name__ == '__main__':
    lp.clear_scene()
    build()
    bpy.context.view_layer.update()
    rig = skeleton()
    lp.join('LooseBoot', elf.boot(0, 'Loose'))
    bpy.context.scene.render.fps = elf.FPS
    for clip, length in [('idle', 60), ('walk', 16), ('sniff', 16), ('run', 10),
                         ('ready', 18), ('grab', 10), ('hop', 6), ('drop', 12), ('sit', 72), ('happy', 12)]:
        elf.action(rig, clip, [(i+1, motion(clip, i/length)) for i in range(0, length+1, 2)])
    if '--export' in sys.argv:
        elf.export(sys.argv[sys.argv.index('--export') + 1])
