"""The Arihu wall sign, one picture per light, so the browser can move the light (frontend/src/signLight.ts).
blender -b -P sign.py -- out=<path> shot=land|port only=preview|passes|height w= h= s=<samples>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
a = dict(x.split('=') for x in sys.argv[sys.argv.index('--')+1:])
W, H, S = int(a.get('w', 960)), int(a.get('h', 600)), int(a.get('s', 64)); out = a['out']; only = a.get('only', 'preview'); shot = a.get('shot', 'land')
sc, root = reset(W, H, S); M = mats()
PW, PH, T0, T1 = 1.06, .50, .050, .073
# wall of vertical slats
for i in range(-46, 47):
    x = i*.058; o = prism(f"slat{i}", [[(x-.0225, -1.7), (x+.0225, -1.7), (x+.0225, 1.7), (x-.0225, 1.7)]], -.022, 0, M['wood'], root, bevel=.0016)
prism("backing", [[(-3, -1.8), (3, -1.8), (3, 1.8), (-3, 1.8)]], -.032, -.030, M['black'], root)
# acrylic plate: faces frosted, sides polished
plate = prism("plate", [rrect(PW, PH, .022)], T0, T1, M['acrylic'], root, bevel=.0012)
rim = prism("rim", [rrect(PW+.0006, PH+.0006, .0223), list(reversed(rrect(PW-.004, PH-.004, .020)))], T0+.0006, T1-.0006, M['edge'], root, bevel=.0004)
for sx in (-1, 1):
    for sy in (-1, 1):
        x, y = sx*(PW/2-.045), sy*(PH/2-.045)
        cyl(.0125, 0, T0, M['steel'], root, x, y); cyl(.0165, T1, T1+.013, M['steel'], root, x, y)
# lockup: brand ratios (cap of Arihu = 38% of the cube, IT Solutions = 45% of that, tracking -2% / +6%)
EH = .285; ew = EH*356/410; cap = EH*.38; gap = .042
t1 = text("Arihu", 700, cap, T1, T1+.012, M['anth'], root, track=.975); t2 = text("IT Solutions", 500, cap*.45, T1, T1+.009, M['anth'], root, track=1.07, bevel=.0004)
tw = max(t1.dimensions.x, t2.dimensions.x); x0 = -(ew+gap+tw)/2
emblem(EH, T1, M, root, cx=x0+ew/2)
line = cap*.45*1.0; block = cap+line+cap*.45; top = block/2
t1.location.x = x0+ew+gap-t1.bound_box[0][0]; t1.location.y = top-cap
t2.location.x = x0+ew+gap-t2.bound_box[0][0]+.002; t2.location.y = top-cap-line-cap*.45
print("lockup", ew, tw, t1.dimensions[:], t2.dimensions[:])
if shot == 'land': camera((-.86, -.50, 1.86), (.02, 0, .03), 43.5, root, shift=(-.055, -.088))
else: camera((-.56, -.36, 2.30), (0, 0, .04), 71, root, shift=(0, 0))
# lights
keys = []
for i, ang in enumerate((-64, -34, -4, 26, 56)):
    r = math.radians(ang); keys.append(area(f"k{i+1}", (1.55*math.sin(r), .80, .06+1.25*math.cos(r)), .42, 21, root))
amb = [area("window", (-2.6, 1.5, 2.2), 1.8, 26, root, color=(.86, .93, 1)), area("fill", (1.8, -.6, 2.6), 2.2, 7, root, color=(.86, .93, 1))]
back = [area("halo", (0, 0, .040), PW*.90, 7.5, root, target=(0, 0, -1), color=LIME[:3], sy=PH*.86)]
lime_mat = M['lime'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']; edge_em = M['edge'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
def state(k=(), ambient=False, lime=False):
    for i, o in enumerate(keys): o.hide_render = (i+1) not in k
    for o in amb: o.hide_render = not ambient
    for o in back: o.hide_render = not lime
    world(.05 if ambient else 0); lime_mat.default_value = 1.0 if lime else 0; edge_em.default_value = .22 if ambient else 0
if only == 'preview': state((2,), True, True); render(out)
elif only == 'height':                      # height above the wall, 0..1 = 0..90 mm, for the parallax
    m = bpy.data.materials.new("hgt"); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear()
    g = nt.nodes.new('ShaderNodeNewGeometry'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); mu = nt.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = -1/.09
    em = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(g.outputs['Position'], sp.inputs[0]); nt.links.new(sp.outputs['Y'], mu.inputs[0]); nt.links.new(mu.outputs[0], em.inputs['Color']); nt.links.new(em.outputs[0], o.inputs[0])
    bpy.context.view_layer.material_override = m; state(); sc.view_settings.view_transform = 'Raw'; sc.cycles.use_denoising = False; sc.cycles.samples = 16; render(out)
elif only == 'passes':
    for name, st in [('amb', dict(ambient=True)), ('lime', dict(lime=True))]+[(f'k{i}', dict(k=(i,))) for i in range(1, 6)]:
        state(**st); render(f"{out}-{name}.png")
