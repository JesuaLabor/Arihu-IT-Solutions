"""The five service objects, seen at the emblem's own angle.
blender -b -P items.py -- out=<path prefix> kinds=cloud,software w= h= s=<samples>"""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
a = dict(x.split('=') for x in sys.argv[sys.argv.index('--')+1:])
W, H, S, out = int(a.get('w', 400)), int(a.get('h', 300)), int(a.get('s', 32)), a['out']
def box(sx, sy, sz, x, y, z, mat, root, r=.004):
    """Box standing on local z: footprint sx*sy centred at x,y, from z up by sz."""
    o = prism("box", [rrect(sx, sy, max(r, .001), 6)], z, z+sz, mat, root, bevel=min(.0022, sz*.2), res=3)
    o.location.x, o.location.y = x, y; return o
def build(kind, M, root):
    A, L, G, E, ST, K = M['anth'], M['lime'], M['acrylic'], M['edge'], M['steel'], M['black']
    if kind == 'managed_it':            # three switches with link lights
        for i in range(3):
            z = .012+i*.066; box(.46, .30, .052, 0, 0, z, A, root, .006)
            for j in range(12):
                x = -.195+j*.030+(.03 if j > 5 else 0)
                p = prism("port", [[(x-.0095, -.0085), (x+.0095, -.0085), (x+.0095, .0085), (x-.0095, .0085)]], 0, .003, K, root, bevel=.0003); p.rotation_euler = (math.pi/2, 0, 0); p.location = (0, -.1500, z+.021)
                on = (j*7+i*5) % 4 != 0
                l = prism("led", [[(x-.0050, -.0022), (x+.0050, -.0022), (x+.0050, .0022), (x-.0050, .0022)]], 0, .002, L if on else K, root, bevel=.0003); l.rotation_euler = (math.pi/2, 0, 0); l.location = (0, -.1508, z+.040)
        for sx in (-1, 1):
            for sy in (-1, 1): cyl(.011, 0, .222, ST, root, sx*.206, sy*.128)
    elif kind == 'cloud':               # acrylic floors on steel standoffs, one floor lit
        for i in range(4):
            z = .020+i*.078; w = .42
            prism("pl", [rrect(w, w, .020)], z, z+.016, G, root, bevel=.0012)
            prism("rim", [rrect(w+.0008, w+.0008, .0204), list(reversed(rrect(w-.005, w-.005, .018)))], z+.0008, z+.0152, L if i == 3 else E, root, bevel=.0004)
            for sx in (-1, 1):
                for sy in (-1, 1): cyl(.009, z-.062 if i else 0, z, ST, root, sx*.170, sy*.170); cyl(.0135, z+.016, z+.021, ST, root, sx*.170, sy*.170)
            if i < 3: box(.10, .20, .040, -.055, 0, z+.016, A, root, .005); box(.08, .20, .028, .065, 0, z+.016, A, root, .005)
        box(.15, .15, .055, 0, 0, .020+3*.078+.016, A, root, .006)
    elif kind == 'software':            # a wall of modules, the made-to-fit one going in
        n, p, b = 3, .118, .108
        for i in range(n):
            for j in range(n):
                for k in range(n):
                    if (i, j, k) == (n-1, 0, n-1): continue
                    box(b, b, b, (i-1)*p, (j-1)*p, k*p, A, root, .005)
        box(b, b, b, p, -p, (n-1)*p+.105, L, root, .005)
    elif kind == 'cybersecurity':       # padlock
        g = bpy.data.objects.new("g", None); link(g, root); g.rotation_euler = (math.pi/2, 0, 0); g.location = (0, .055, 0)
        prism("body", [rrect(.30, .235, .026)], 0, .110, A, g, bevel=.004, res=4).location = (0, .1175, .055)
        prism("face", [rrect(.236, .172, .014)], 0, .006, G, g, bevel=.0012).location = (0, .1175, .1125)
        prism("disc", [[(.036*math.cos(t*math.pi/24), .036*math.sin(t*math.pi/24)) for t in range(48)]], 0, .006, L, g, bevel=.001).location = (0, .128, .118)
        prism("slot", [[(-.007, -.030), (.007, -.030), (.0055, .004), (-.0055, .004)]], 0, .003, K, g, bevel=.0004).location = (0, .128, .1225)
        c = bpy.data.curves.new("sh", 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .0165; c.bevel_resolution = 10
        pts = [(-.088, .20, .055)]+[(-.088*math.cos(math.pi*t/24), .305+.088*math.sin(math.pi*t/24), .055) for t in range(25)]+[(.088, .20, .055)]
        sp = c.splines.new('POLY'); sp.points.add(len(pts)-1)
        for q, v in zip(sp.points, pts): q.co = (*v, 1)
        sp.use_smooth = True; link(bpy.data.objects.new("sh", c), g, ST)
    elif kind == 'tabulation':          # podium with a crown on first place
        for x, h, m in ((-.165, .105, A), (0, .170, A), (.165, .070, A)):
            box(.158, .20, h-.012, x, 0, 0, m, root, .005); box(.158, .20, .012, x, 0, h-.012, L if x == 0 else G, root, .005)
        import bmesh
        n, R = 10*16, .056; me = bpy.data.meshes.new("crown"); bm = bmesh.new(); rings = []
        for rad in (R, R-.0055):
            lo, hi = [], []
            for i in range(n):
                t = 2*math.pi*i/n; tri = 1-abs(((i/16) % 1)*2-1); f = .030+.042*tri; rr = rad*(1+.10*(f/.072))
                lo.append(bm.verts.new((rad*math.cos(t), rad*math.sin(t), 0))); hi.append(bm.verts.new((rr*math.cos(t), rr*math.sin(t), f)))
            rings.append((lo, hi))
        (l1, h1), (l2, h2) = rings
        for i in range(n):
            j = (i+1) % n
            for q in ((l1[i], l1[j], h1[j], h1[i]), (l2[j], l2[i], h2[i], h2[j]), (h1[i], h1[j], h2[j], h2[i]), (l1[j], l1[i], l2[i], l2[j])): bm.faces.new(q)
        bm.normal_update(); bm.to_mesh(me); bm.free(); cr = link(bpy.data.objects.new("crown", me), root, ST, (0, 0, .1705))
        for i in range(10):
            t = 2*math.pi*(i+.5)/10; bpy.ops.mesh.primitive_uv_sphere_add(radius=.0062, segments=24, ring_count=12); o = bpy.context.object
            o.parent = root; o.location = (R*1.1*math.cos(t), R*1.1*math.sin(t), .1705+.076); o.data.materials.append(L); [setattr(p, 'use_smooth', True) for p in o.data.polygons]
SPAN = dict(managed_it=.62, cloud=.70, software=.66, cybersecurity=.62, tabulation=.66); MID = dict(managed_it=.10, cloud=.16, software=.19, cybersecurity=.19, tabulation=.11)
for kind in a.get('kinds', 'managed_it,cloud,software,cybersecurity,tabulation').split(','):
    s, root = reset(W, H, S); root.rotation_euler = (0, 0, 0); M = mats()   # local z is up here
    s.render.film_transparent = True; build(kind, M, root)
    bpy.ops.mesh.primitive_plane_add(size=6); f = bpy.context.object; f.is_shadow_catcher = True
    cam = bpy.data.cameras.new("iso"); cam.type = 'ORTHO'; cam.ortho_scale = SPAN[kind]*W/H*.98; co = bpy.data.objects.new("iso", cam); s.collection.objects.link(co)
    d = 4; el = math.radians(35.264); az = math.radians(-45); mid = Vector((0, 0, MID[kind])); co.location = mid+Vector((d*math.cos(el)*math.cos(az+0), d*math.cos(el)*math.sin(az), d*math.sin(el)))
    co.rotation_euler = (co.location-mid).to_track_quat('Z', 'Y').to_euler(); s.camera = co
    def sun(loc, size, w, col=(1, 1, 1)):
        l = bpy.data.lights.new("a", 'AREA'); l.energy = w; l.size = size; l.color = col; o = bpy.data.objects.new("a", l); s.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(loc)-Vector((0, 0, .1))).to_track_quat('Z', 'Y').to_euler()
    sun((-.9, -1.3, 1.9), .8, 46); sun((1.9, -.5, 1.1), 1.4, 26, (.9, .95, 1)); sun((-.6, 1.6, 1.4), 1.2, 22); world(.55, (1, 1, 1, 1))
    M['lime'].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = .95
    render(f"{out}-{kind}.png")
