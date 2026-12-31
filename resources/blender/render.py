# SPDX-License-Identifier: GPL-3.0-or-later
# Draws a 3D scene of a Milo video with Blender: blender -b --factory-startup -P render.py -- <folder>
import base64, bpy, json, math, os, sys
import numpy as np
from mathutils import Matrix, Vector
home = sys.argv[sys.argv.index('--') + 1]
job = json.load(open(os.path.join(home, 'job.json'), encoding='utf8'))
head = job['head']; W, H = head['W'], head['H']
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; r = S.render
names = [e.identifier for e in r.bl_rna.properties['engine'].enum_items]
r.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in names else 'BLENDER_EEVEE_NEXT'
S.eevee.taa_render_samples = job.get('samples', 16); S.eevee.use_raytracing = True; S.eevee.use_shadows = True
r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 95
S.view_settings.view_transform = 'Khronos PBR Neutral'; S.view_settings.exposure = math.log2(head['exposure'])
f32 = lambda s: np.frombuffer(base64.b64decode(s), np.float32)
def image(data, name):
    path = os.path.join(home, name + '.png')
    open(path, 'wb').write(base64.b64decode(data))
    return bpy.data.images.load(path)
def tree(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    return m, t, t.nodes.new('ShaderNodeOutputMaterial')
def glow(name, color, power=1, img=None):
    m, t, out = tree(name); e = t.nodes.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*color, 1); e.inputs['Strength'].default_value = power
    if img: i = t.nodes.new('ShaderNodeTexImage'); i.image = img; i.extension = 'EXTEND'; t.links.new(i.outputs['Color'], e.inputs['Color'])
    t.links.new(e.outputs[0], out.inputs['Surface']); return m
def add(name, data):
    o = bpy.data.objects.new(name, data); S.collection.objects.link(o); return o
def plane(name, w, h, m):
    d = bpy.data.meshes.new(name); d.from_pydata([(-w/2, -h/2, 0), (w/2, -h/2, 0), (w/2, h/2, 0), (-w/2, h/2, 0)], [], [(0, 1, 2, 3)])
    u = d.uv_layers.new(); u.data.foreach_set('uv', [0, 0, 1, 0, 1, 1, 0, 1]); d.materials.append(m); return add(name, d)
# Light: the lamps of the kit, far away, so that they are seen in reflections only.
FAR = 4
w = S.world = bpy.data.worlds.new('w'); w.use_nodes = True; t = w.node_tree; bg = t.nodes['Background']; bg.inputs['Strength'].default_value = head['env']
co = t.nodes.new('ShaderNodeTexCoord'); se = t.nodes.new('ShaderNodeSeparateXYZ'); ma = t.nodes.new('ShaderNodeMapRange'); ma.inputs['From Min'].default_value = -1; ra = t.nodes.new('ShaderNodeValToRGB')
t.links.new(co.outputs['Generated'], se.inputs[0]); t.links.new(se.outputs['Y'], ma.inputs['Value']); t.links.new(ma.outputs[0], ra.inputs[0]); t.links.new(ra.outputs[0], bg.inputs[0])
ra.color_ramp.elements[0].color = (*head['low'], 1); ra.color_ramp.elements[1].color = (*head['again'], 1); ra.color_ramp.elements.new(.5).color = (*head['mid'], 1)
night = head['night']; col = head['colours']
for x, y, z, a, b, power, k in [(-9, 13, 9, 12, 7, 5 if night else 7, (1, 1, 1)), (15, 5, 7, 3, 14, 3.4 if night else 4, (1, 1, 1)), (-16, 2, -3, 2.4, 16, 3, col['main'] if night else (1, 1, 1)), (2, 17, -8, 16, 3, 3, (1, 1, 1))]:
    l = bpy.data.lights.new('lamp', 'AREA'); l.shape = 'RECTANGLE'; l.size, l.size_y = a * FAR, b * FAR; l.color = k; l.energy = power * head['env'] * math.pi * a * b * FAR * FAR
    o = add('lamp', l); o.location = Vector((x, y, z)) * FAR; o.rotation_euler = (-Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
for s, angle, part in ((head['sun'], .06, 1), (head['rim'], .1, .35)):
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = s['power'] * part; l.color = s['color']; l.angle = angle
    o = add('sun', l); o.rotation_euler = (-Vector(s['at'])).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False
cam = add('cam', bpy.data.cameras.new('cam')); S.camera = cam; cam.data.sensor_fit = 'HORIZONTAL'; cam.data.sensor_width = 36; cam.data.clip_end = 400; cam.data.clip_start = .5
back = plane('back', 1, 1, glow('back', head['back'].get('color', (1, 1, 1)), 1, image(head['back']['map'], 'back') if head['back'].get('map') else None))
for v in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(back, v, False)
mats, bodies, objs = {}, {}, {}
def make(id, m, solid):
    if m.get('mirror'):
        a, t, out = tree(id); g = t.nodes.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .04; t.links.new(g.outputs[0], out.inputs['Surface']); return a, None
    img = image(m['map'], 'm' + id[:8]) if m.get('map') else None
    a, t, out = tree(id); n = t.nodes
    see = n.new('ShaderNodeValue'); see.outputs[0].default_value = 1
    if m.get('basic'):
        b = n.new('ShaderNodeEmission'); b.inputs['Color'].default_value = (*m['color'], 1); into = b.inputs['Color']
    else:
        b = n.new('ShaderNodeBsdfPrincipled'); into = b.inputs['Base Color']; into.default_value = (*(c * k for c, k in zip(m['color'], (.72, .92, 1) if m['glass'] else (1, 1, 1))), 1)
        for k, v in (('Roughness', m['rough']), ('Metallic', m['metal']), ('Coat Weight', m['coat']), ('Coat Roughness', m['coatRough']), ('Transmission Weight', m['glass']), ('IOR', m['ior']), ('Sheen Weight', m['sheen'] * .3), ('Emission Strength', 1)): b.inputs[k].default_value = v
        b.inputs['Emission Color'].default_value = (*m['glow'], 1)
    if img: i = n.new('ShaderNodeTexImage'); i.image = img; i.extension = 'EXTEND'; t.links.new(i.outputs['Color'], into)
    last = b.outputs[0]
    f = head['fog']
    if f and m.get('fog', True):
        d = n.new('ShaderNodeCameraData'); q = n.new('ShaderNodeMapRange'); q.interpolation_type = 'SMOOTHSTEP'; q.inputs['From Min'].default_value = f['near']; q.inputs['From Max'].default_value = f['far']
        e = n.new('ShaderNodeEmission'); e.inputs['Color'].default_value = (*f['color'], 1); x = n.new('ShaderNodeMixShader')
        t.links.new(d.outputs['View Z Depth'], q.inputs['Value']); t.links.new(q.outputs[0], x.inputs[0]); t.links.new(last, x.inputs[1]); t.links.new(e.outputs[0], x.inputs[2]); last = x.outputs[0]
    # Water that is nearly closed counts as closed: only then it mirrors what is around it.
    if m.get('clear') and not (solid and m.get('coat')):
        c = n.new('ShaderNodeBsdfTransparent'); fac = see.outputs[0]
        if img: k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; t.links.new(fac, k.inputs[0]); t.links.new(i.outputs['Alpha'], k.inputs[1]); fac = k.outputs[0]
        if m.get('add'):
            t.links.new(fac, b.inputs['Strength']); x = n.new('ShaderNodeAddShader'); t.links.new(c.outputs[0], x.inputs[0]); t.links.new(last, x.inputs[1])
        else:
            x = n.new('ShaderNodeMixShader'); t.links.new(fac, x.inputs[0]); t.links.new(c.outputs[0], x.inputs[1]); t.links.new(last, x.inputs[2])
        last = x.outputs[0]
        a.surface_render_method = 'BLENDED'
    if m.get('glass'): a.use_raytrace_refraction = True
    t.links.new(last, out.inputs['Surface'])
    return a, see
def body(id, d, flat):
    at = f32(d['at']).reshape(-1, 3)
    ix = np.frombuffer(base64.b64decode(d['index']), np.uint32).astype(np.int32) if d['index'] else np.arange(len(at), dtype=np.int32)
    return dict(at=at, ix=ix, n=f32(d['normal']).reshape(-1, 3) if d['normal'] else None, uv=f32(d['uv']).reshape(-1, 2) if d['uv'] else None, flat=flat, mesh=None)
def fill(me, at, b, count=1):
    ix = b['ix']; n = len(ix)
    if count > 1: ix = (ix[None, :] + (np.arange(count) * len(b['at']))[:, None]).ravel(); n = len(ix)
    if len(me.vertices) != len(at):
        me.clear_geometry(); me.vertices.add(len(at)); me.loops.add(n); me.polygons.add(n // 3)
        me.loops.foreach_set('vertex_index', ix); me.polygons.foreach_set('loop_start', np.arange(0, n, 3, dtype=np.int32))
        me.polygons.foreach_set('use_smooth', np.full(n // 3, not b['flat']))
        if b['uv'] is not None and count == 1: me.uv_layers.new().data.foreach_set('uv', b['uv'][ix].ravel())
    me.vertices.foreach_set('co', at.astype(np.float32).ravel()); me.update(); 
    if b['n'] is not None and count == 1 and not b['flat']: me.normals_split_custom_set_from_vertices(b['n'])
for i, name in enumerate(job['frames']):
    out = os.path.join(home, name + '.jpg')
    f = json.load(open(os.path.join(home, name + '.json'), encoding='utf8')); os.remove(os.path.join(home, name + '.json'))
    first = {g['mat']: g['see'] for g in f['things']}
    for id, m in f['mats'].items(): mats[id] = (*make(id, m, first.get(id, 1) > .9), m)
    for id, d in f['bodies'].items(): bodies[id] = d
    seen = set()
    for g in f['things']:
        a, see, m = mats[g['mat']]
        if see: see.outputs[0].default_value = g['see']
        if m.get('points'): continue
        seen.add(g['id']); o = objs.get(g['id'])
        if isinstance(bodies[g['body']], dict) and 'ix' not in bodies[g['body']]: bodies[g['body']] = body(g['body'], bodies[g['body']], m.get('flat'))
        b = bodies[g['body']]
        if not o:
            o = add(g['id'], bpy.data.meshes.new(g['id'])); o.data.materials.append(a); o['b'] = ''; objs[g['id']] = o; o.visible_shadow = g['shadow'] or bool(m.get('glass'))
        key = g['body'] + (f"#{hash(g['many'])}" if g['many'] else '')
        if o['b'] != key:
            # Water and swimming fish have a new body in every picture: the old one is not needed again.
            was = o['b'].split('/')
            if len(was) > 2 or (len(was) == 2 and was[1] != '0' and was[1].isdigit()): bodies.pop(o['b'], None)
            at = b['at']; count = 1
            if g['many']:
                k = f32(g['many']).reshape(-1, 4, 4); count = len(k); v = np.concatenate([at, np.ones((len(at), 1), np.float32)], 1); at = np.einsum('vi,kij->kvj', v, k)[:, :, :3].reshape(-1, 3)
            fill(o.data, at, b, count); o['b'] = key
        o.matrix_world = Matrix(f32(g['m']).reshape(4, 4).T.tolist())
    for id, o in objs.items(): o.hide_render = id not in seen
    x, y, z = f['eye']; wu, hu = W / 100, H / 100
    cam.location = (x, y, z); cam.data.lens = 36 * z / wu; cam.data.shift_x = -x / wu; cam.data.shift_y = -y / wu
    k = (z + 150) / z; back.location = (x - x * k, y - y * k, -150); back.scale = (wu * k, hu * k, 1)
    r.filepath = out; bpy.ops.render.render(write_still=True); print('DRAWN', i + 1, flush=True)
