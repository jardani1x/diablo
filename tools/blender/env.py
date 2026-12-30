"""A night to be mirrored in steel: broken cloud with a moon behind it, a ragged treeline, and a few fires low down. Red is sky, green is flame.
Rendered by Cycles through a panoramic lens, 256 by 128, tiny on purpose: the renderer blurs it by how rough a thing is."""

import sys, os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
from PIL import Image


def shot(kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    c = bpy.context.scene
    c.render.engine = 'CYCLES'
    c.cycles.samples = 96
    c.cycles.use_denoising = False
    c.render.resolution_x, c.render.resolution_y = 512, 256
    c.view_settings.view_transform = 'Raw'
    r = np.random.default_rng(4)
    w = bpy.data.worlds.new('w')
    c.world = w
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N['Background']
    tc = N.new('ShaderNodeTexCoord')
    n = N.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 2.6
    n.inputs['Detail'].default_value = 9
    n.inputs['Distortion'].default_value = 0.7
    L.new(tc.outputs['Generated'], n.inputs['Vector'])
    cr = N.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].position = 0.4
    cr.color_ramp.elements[0].color = (0.05, 0.05, 0.05, 1)
    cr.color_ramp.elements[1].position = 0.72
    cr.color_ramp.elements[1].color = (0.75, 0.75, 0.75, 1)
    L.new(n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0], cr.inputs[0])
    L.new(cr.outputs[0], bg.inputs[0])
    bg.inputs[1].default_value = 1.0 if kind == 'sky' else 0.0

    def mat(col, e):
        m = bpy.data.materials.new('m')
        m.use_nodes = True
        t = m.node_tree
        t.nodes.clear()
        o = t.nodes.new('ShaderNodeOutputMaterial')
        q = t.nodes.new('ShaderNodeEmission')
        q.inputs[0].default_value = (col, col, col, 1)
        q.inputs[1].default_value = e
        t.links.new(q.outputs[0], o.inputs[0])
        return m

    dark = mat(0.012, 1)
    hot = mat(1, 6 if kind == 'fire' else 0)
    moon = mat(1, 3.5 if kind == 'sky' else 0)

    def put(v, f, m):
        q = bpy.data.meshes.new('x')
        q.from_pydata([tuple(a) for a in v], [], [tuple(int(k) for k in a) for a in f])
        o = bpy.data.objects.new('x', q)
        q.materials.append(m)
        c.collection.objects.link(o)

    v, f = ico(3)
    put(v * 1.6 + [9, 14, 15], f, moon)
    put(np.array([[-60, -60, -1.7], [60, -60, -1.7], [60, 60, -1.7], [-60, 60, -1.7]]), [(0, 1, 2, 3)], dark)
    for _ in range(150):
        a = r.uniform(0, TAU)
        d = r.uniform(14, 26)
        h = r.uniform(1.5, 7)
        w_ = r.uniform(0.6, 2.2)
        p = np.array([math.cos(a), math.sin(a)]) * d
        put(
            np.array(
                [
                    [p[0] - w_ * math.sin(a), p[1] + w_ * math.cos(a), -1.7],
                    [p[0] + w_ * math.sin(a), p[1] - w_ * math.cos(a), -1.7],
                    [p[0], p[1], h],
                ]
            ),
            [(0, 1, 2)],
            dark,
        )
    for a in (0.4, 1.9, 2.6, 3.9, 5.2):
        d = 6.0
        put(v * np.array([0.22, 0.22, 0.55]) + [math.cos(a) * d, math.sin(a) * d, -0.4 + 0.5 * math.sin(a * 3)], f, hot)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.type = 'PANO'
    cam.data.panorama_type = 'EQUIRECTANGULAR'
    cam.rotation_euler = (math.pi / 2, 0, 0)
    c.collection.objects.link(cam)
    c.camera = cam
    f_ = os.path.join(tempfile.mkdtemp(), 'e.png')
    c.render.filepath = f_
    c.render.image_settings.file_format = 'PNG'
    c.render.image_settings.color_depth = '16'
    bpy.ops.render.render(write_still=True)
    return np.asarray(Image.open(f_)).astype(np.float32)


a, b = shot('sky'), shot('fire')
m = lambda q: q[..., 0] / (65535 if q.max() > 255 else 255)
o = np.dstack([m(a), m(b), 0 * m(a)])
Image.fromarray((np.clip(o, 0, 1) * 255).astype(np.uint8)).resize((256, 128), Image.BOX).save(
    os.path.join(ROOT, 'public/tex/env.webp'), quality=90
)
