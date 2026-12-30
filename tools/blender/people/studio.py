"""A quick look at a figure: Cycles, a warm key, a cold rim, grey floor. For checking work, not for the game."""

import bpy, numpy as np, math, os


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 24
    s.cycles.use_denoising = True
    s.render.threads_mode = 'AUTO'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    return s


def add(m, name, mat=None, smooth=True):
    me = bpy.data.meshes.new(name)
    v = m.v
    me.from_pydata([(x, -z, y) for x, y, z in v], [], m.f.tolist())
    uv = me.uv_layers.new(name='uv0')
    li = np.zeros(len(me.loops), int)
    me.loops.foreach_get('vertex_index', li)
    uv.data.foreach_set('uv', m.uv[li].ravel())
    for k, a in m.at.items():
        q = me.attributes.new(k, 'FLOAT', 'POINT')
        q.data.foreach_set('value', a.astype(np.float32))
    me.normals_split_custom_set_from_vertices([(x, -z, y) for x, y, z in m.normals()]) if smooth else None
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if mat:
        me.materials.append(mat)
    return o


def light(kind, loc, energy, col, size=1.0, to=(0, 0, 1)):
    from mathutils import Vector

    d = bpy.data.lights.new('l', kind)
    d.energy = energy
    d.color = col
    if kind == 'AREA':
        d.size = size
    o = bpy.data.objects.new('l', d)
    o.location = loc
    o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)


def shoot(out, w=900, h=900, at=(0, 0, 0.95), dist=4.2, yaw=25, pitch=8, lens=60, floor=True, samples=24, sky=0.12):
    from mathutils import Vector

    s = bpy.context.scene
    s.cycles.samples = samples
    w_ = bpy.data.worlds.new('w')
    s.world = w_
    w_.use_nodes = True
    w_.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.42, 0.55, 1)
    w_.node_tree.nodes['Background'].inputs[1].default_value = sky
    light('AREA', (-2.4, -3, 3.4), 260, (1, 0.82, 0.62), 1.2, at)
    light('AREA', (2.8, 2.6, 2.8), 300, (0.55, 0.7, 1), 1.0, at)
    light('AREA', (3, -2.5, 1.2), 40, (0.8, 0.85, 1), 2, at)
    if floor:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, 0))
        m = bpy.data.materials.new('fl')
        m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.045, 0.04, 1)
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
        bpy.context.object.data.materials.append(m)
    c = bpy.data.cameras.new('c')
    c.lens = lens
    o = bpy.data.objects.new('c', c)
    y, p = math.radians(yaw), math.radians(pitch)
    o.location = Vector(at) + Vector((math.sin(y) * math.cos(p), -math.cos(y) * math.cos(p), math.sin(p))) * dist
    o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
    s.collection.objects.link(o)
    s.camera = o
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.filepath = os.path.abspath(out)
    s.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
