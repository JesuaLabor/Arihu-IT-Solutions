"""Shared kit for the Arihu renders: the official emblem polygons, brand font and the sign's materials.
Local frame: x right, y up, z towards the viewer (root is rotated +90 deg about X)."""
import bpy, math, sys, os
from mathutils import Vector, Matrix

FONTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../frontend/node_modules/@fontsource/montserrat/files/")
# Same polygons as frontend/src/components/Logo.tsx (viewBox 222 85 356 410)
HEX = "400.00,85.00 577.54,187.50 577.54,392.50 400.00,495.00 222.46,392.50 222.46,187.50"
BLOCKS = [
 "400.00,101.40 558.01,192.62 513.62,218.25 400.00,152.65 286.38,218.25 241.99,192.62",
 "236.67,201.85 286.38,230.55 286.38,413.00 236.67,384.30",
 "563.33,201.85 513.62,230.55 513.62,413.00 563.33,384.30",
 "400.00,218.25 465.69,256.18 400.00,294.10 334.31,256.18",
 "330.76,265.40 395.56,302.81 395.56,366.36 330.76,328.95",
 "469.24,265.40 404.44,302.81 404.44,366.36 469.24,328.95",
 "330.76,369.95 395.56,407.36 395.56,476.04 330.76,438.62",
 "469.24,369.95 404.44,407.36 404.44,476.04 469.24,438.62",
]
def srgb(h):
    c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c) + (1,)
LIME, ANTH, OBS = srgb("8CE600"), srgb("262A30"), srgb("14181D")

def reset(w, h, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
    s.cycles.samples = samples; s.cycles.use_denoising = True
    s.cycles.max_bounces = 10; s.cycles.transmission_bounces = 8
    s.cycles.sample_clamp_indirect = 4; s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False
    s.render.resolution_x, s.render.resolution_y = w, h
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_depth = '16'
    s.render.use_persistent_data = True
    w_ = bpy.data.worlds.new("w"); s.world = w_; w_.use_nodes = True
    root = bpy.data.objects.new("root", None); s.collection.objects.link(root)
    root.rotation_euler = (math.pi/2, 0, 0)
    return s, root

def principled(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, b

def mats():
    M = {}
    M['anth'], _ = principled("anth", Base_Color=ANTH, Roughness=.36, Metallic=.25, Coat_Weight=.15, Coat_Roughness=.25)
    m, b = principled("lime", Base_Color=tuple(c*.22 for c in LIME[:3])+(1,), Roughness=.4, Emission_Color=LIME, Emission_Strength=1.0); M['lime'] = m
    # frosted acrylic: part diffuse scatter, part rough transmission
    m, b = principled("acrylic", Base_Color=(.70, .82, .79, 1), Roughness=.42, IOR=1.49, Transmission_Weight=.55); M['acrylic'] = m
    nt = m.node_tree; n = nt.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 900
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .06; bp.inputs['Distance'].default_value = .0004
    tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    nt.links.new(n.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
    m, b = principled("edge", Base_Color=(.52, .90, .80, 1), Roughness=.2, IOR=1.49, Transmission_Weight=.2, Emission_Color=(.30, .66, .54, 1), Emission_Strength=.16); M['edge'] = m
    m, b = principled("steel", Base_Color=(.60, .61, .62, 1), Metallic=1, Roughness=.26, Anisotropic=.85); M['steel'] = m
    nt = m.node_tree; t = nt.nodes.new('ShaderNodeTangent'); t.direction_type = 'RADIAL'; t.axis = 'Z'; nt.links.new(t.outputs[0], b.inputs['Tangent'])
    # dark stained timber: long grain through stretched noise
    m, b = principled("wood", Roughness=.52); M['wood'] = m
    nt = m.node_tree; tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (90, 5, 90)
    oi = nt.nodes.new('ShaderNodeObjectInfo'); ad = nt.nodes.new('ShaderNodeVectorMath'); ad.operation = 'ADD'
    ns = nt.nodes.new('ShaderNodeTexNoise'); ns.inputs['Detail'].default_value = 8; ns.inputs['Roughness'].default_value = .62
    cr = nt.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = .32; cr.color_ramp.elements[1].position = .72
    cr.color_ramp.elements[0].color = (.010, .012, .015, 1); cr.color_ramp.elements[1].color = (.034, .039, .046, 1)
    sc = nt.nodes.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 40
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); nt.links.new(oi.outputs['Random'], sc.inputs[0]); nt.links.new(mp.outputs[0], ad.inputs[0]); nt.links.new(sc.outputs[0], ad.inputs[1])
    nt.links.new(ad.outputs[0], ns.inputs['Vector']); nt.links.new(ns.outputs[0], cr.inputs[0]); nt.links.new(cr.outputs[0], b.inputs['Base Color'])
    bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .35; bp.inputs['Distance'].default_value = .0006
    nt.links.new(ns.outputs[0], bp.inputs['Height']); nt.links.new(bp.outputs[0], b.inputs['Normal'])
    M['black'], _ = principled("black", Base_Color=(.004, .004, .005, 1), Roughness=.9)
    return M

def link(o, root, mat=None, loc=(0, 0, 0)):
    bpy.context.scene.collection.objects.link(o); o.parent = root; o.location = loc
    if mat: o.data.materials.append(mat)
    return o

def prism(name, loops, z0, z1, mat, root, bevel=.0007, res=2):
    """Extruded outline(s) from z0 to z1; later loops are holes. Points are (x, y)."""
    c = bpy.data.curves.new(name, 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'
    for pts in loops:
        sp = c.splines.new('POLY'); sp.points.add(len(pts)-1); sp.use_cyclic_u = True
        for p, (x, y) in zip(sp.points, pts): p.co = (x, y, 0, 1)
    c.extrude = (z1-z0)/2 - bevel; c.bevel_depth = bevel; c.bevel_resolution = res; c.offset = -bevel
    return link(bpy.data.objects.new(name, c), root, mat, (0, 0, (z0+z1)/2))

def logo_pts(s, h): # svg -> metres, centred, y up
    k = h/410
    return [((float(a)-400)*k, -(float(b)-290)*k) for a, b in (p.split(',') for p in s.split())]

def rrect(w, h, r, n=10):
    pts = []
    for cx, cy, a0 in ((w/2-r, h/2-r, 0), (-w/2+r, h/2-r, 90), (-w/2+r, -h/2+r, 180), (w/2-r, -h/2+r, 270)):
        for i in range(n+1):
            a = math.radians(a0+90*i/n); pts.append((cx+r*math.cos(a), cy+r*math.sin(a)))
    return pts

def text(body, weight, cap, z0, z1, mat, root, track=1.0, bevel=.0006):
    f = bpy.data.fonts.load(FONTS+f"montserrat-latin-{weight}-normal.woff", check_existing=True)
    def mk(t):
        c = bpy.data.curves.new(t, 'FONT'); c.body = t; c.font = f; c.size = 1; c.space_character = track; c.align_x = 'LEFT'
        return bpy.data.objects.new(t, c)
    probe = mk("H"); bpy.context.scene.collection.objects.link(probe); bpy.context.view_layer.update()
    k = cap/probe.dimensions.y; bpy.data.objects.remove(probe)
    o = mk(body); o.data.size = k; o.data.extrude = (z1-z0)/2-bevel; o.data.bevel_depth = bevel; o.data.bevel_resolution = 2; o.data.offset = -bevel
    link(o, root, mat, (0, 0, (z0+z1)/2)); bpy.context.view_layer.update()
    return o

def cyl(r, z0, z1, mat, root, x=0, y=0, bevel=.0012, seg=96):
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=z1-z0); o = bpy.context.object
    o.parent = root; o.location = (x, y, (z0+z1)/2); o.data.materials.append(mat)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    try: bpy.ops.object.shade_smooth_by_angle(angle=.6)
    except Exception: pass
    return o

def emblem(h, z0, M, root, base=.0035, thick=.013, cx=0, cy=0):
    g = bpy.data.objects.new("emblem", None); link(g, root, None, (cx, cy, 0))
    prism("limehex", [logo_pts(HEX, h)], z0, z0+base, M['lime'], g, bevel=.0008)
    for i, b in enumerate(BLOCKS): prism(f"block{i}", [logo_pts(b, h)], z0+base, z0+thick, M['anth'], g)
    return g

def look(loc, target):
    """Aim -Z at target with local +Y up (the default track quaternion assumes world Z up)."""
    z = (Vector(loc)-Vector(target)).normalized(); x = Vector((0, 1, 0)).cross(z)
    x = Vector((1, 0, 0)) if x.length < 1e-6 else x.normalized(); y = z.cross(x)
    return Matrix((x, y, z)).transposed().to_euler()

def area(name, loc, size, watts, root, target=(0, 0, .06), color=(1, 1, 1), sy=None):
    l = bpy.data.lights.new(name, 'AREA'); l.energy = watts; l.size = size; l.color = color
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = bpy.data.objects.new(name, l); link(o, root, None, loc)
    o.rotation_euler = look(loc, target)
    return o

def camera(loc, target, lens, root, shift=(0, 0), fstop=None):
    c = bpy.data.cameras.new("cam"); c.lens = lens; c.shift_x, c.shift_y = shift
    o = bpy.data.objects.new("cam", c); link(o, root, None, loc)
    o.rotation_euler = look(loc, target)
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = (Vector(target)-Vector(loc)).length
    bpy.context.scene.camera = o; return o

def world(strength, color=(.75, .85, 1, 1)):
    bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = color; bg.inputs[1].default_value = strength

def render(path):
    bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True); print("SAVED", path, flush=True)
