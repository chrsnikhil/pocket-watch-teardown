"""
Builds the ETA 6497-1 pocket watch in Blender and exports assets/watch.glb.

Run:  blender -b --factory-startup --python blender/build_watch.py

Frames (all millimetres):
  MOVEMENT  caseback view of the movement: +x right, +y to the crown, +z towards the caseback.
            The pillar plate's bridge-side face is z = 0.
  FRONT     dial view: +z towards the person reading the dial (three.js rotates it into place).
  CASE      the case, dial facing +z.

Node naming contract with the web page:
  slot_<name>   a part (or assembly) the teardown timeline moves
  rotor_<name>  a child that the running movement spins about its local z
Materials are named; the page swaps each for a tuned MeshPhysicalMaterial.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector, Matrix
from shapely.geometry import Polygon, Point, LineString, MultiPolygon
from shapely.ops import unary_union
from shapely import affinity

TAU = math.tau
HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.path.dirname(HERE)
OUT = os.path.join(PROJ, 'assets', 'watch.glb')
FONTS = os.path.join(PROJ, 'assets', 'fonts')

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
STATS = {'objects': 0}

# ---------------------------------------------------------------- reference data
R = 18.3
def n(x, y): return (x * R, y * R)
POS = {
    'center': n(0, 0), 'third': n(-0.127, -0.326), 'fourth': n(0, -0.547), 'escape': n(0.24, -0.566),
    'pallet': n(0.371, -0.423), 'balance': n(0.538, -0.23), 'barrel': n(-0.45, 0.242), 'crownW': n(0, 0.586),
}
TRAIN = dict(barrel=84, centerPinion=12, center=80, thirdPinion=10, third=75, fourthPinion=10, fourth=80, escapePinion=8, escape=15)
def dist(a, b): return math.hypot(a[0] - b[0], a[1] - b[1])
def module_for(a, b, z1, z2): return 2 * dist(a, b) / (z1 + z2)
M = {
    'barrel': module_for(POS['barrel'], POS['center'], TRAIN['barrel'], TRAIN['centerPinion']),
    'center': module_for(POS['center'], POS['third'], TRAIN['center'], TRAIN['thirdPinion']),
    'third': module_for(POS['third'], POS['fourth'], TRAIN['third'], TRAIN['fourthPinion']),
    'fourth': module_for(POS['fourth'], POS['escape'], TRAIN['fourth'], TRAIN['escapePinion']),
}
BRIDGE_Z = (2.15, 2.95)
COCK_Z = (2.78, 3.55)
WIND_Z = (2.95, 3.3)
KEY_Z = -1.3

# ---------------------------------------------------------------- materials
def material(name, rgb, metal, rough, alpha=1.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    return m
MAT = {
    'gold_case':     material('gold_case', (1.0, 0.77, 0.38), 1, 0.16),
    'gold_satin':    material('gold_satin', (1.0, 0.77, 0.38), 1, 0.35),
    'gold_guilloche':material('gold_guilloche', (1.0, 0.77, 0.38), 1, 0.22),
    'plate_perlage': material('plate_perlage', (0.86, 0.86, 0.87), 1, 0.38),
    'bridge_cotes':  material('bridge_cotes', (0.88, 0.88, 0.89), 1, 0.22),
    'rhodium':       material('rhodium', (0.88, 0.88, 0.89), 1, 0.2),
    'gilt':          material('gilt', (0.95, 0.74, 0.42), 1, 0.25),
    'gilt_fill':     material('gilt_fill', (0.98, 0.78, 0.4), 1, 0.3),
    'steel':         material('steel', (0.82, 0.82, 0.83), 1, 0.12),
    'steel_satin':   material('steel_satin', (0.8, 0.8, 0.81), 1, 0.3),
    'steel_sunburst':material('steel_sunburst', (0.84, 0.84, 0.85), 1, 0.2),
    'steel_dark':    material('steel_dark', (0.35, 0.36, 0.38), 1, 0.3),
    'blued':         material('blued', (0.08, 0.16, 0.6), 1, 0.15),
    'ruby':          material('ruby', (0.75, 0.03, 0.08), 0, 0.03),
    'balance':       material('balance', (0.93, 0.72, 0.5), 1, 0.2),
    'enamel':        material('enamel', (0.96, 0.94, 0.9), 0, 0.15),
    'glass':         material('glass', (1, 1, 1), 0, 0.0, alpha=0.1),
    'brass':         material('brass', (0.9, 0.7, 0.35), 1, 0.3),
    'lacquer':       material('lacquer', (0.02, 0.02, 0.02), 0, 0.25),
}

# ---------------------------------------------------------------- scene helpers
def link(ob, parent=None):
    SC.collection.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    STATS['objects'] += 1
    return ob

def empty(name, parent=None, loc=(0, 0, 0), rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.5
    e.location = loc
    e.rotation_euler = rot
    return link(e, parent)

def slot(name, parent, x=0.0, y=0.0, z=0.0):
    return empty('slot_' + name, parent, (x, y, z))

def rotor(name, parent):
    return empty('rotor_' + name, parent)

def evaluated_mesh(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    return bpy.data.meshes.new_from_object(ob.evaluated_get(dg))

def bm_to_object(bm, name, mat, parent=None, loc=(0, 0, 0), smooth_angle=32, uv=None):
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    link(ob, parent)
    finish(ob, mat, smooth_angle, uv)
    return ob

def finish(ob, mat, smooth_angle=32, uv=None):
    me = ob.data
    if uv is None and not me.uv_layers:
        uv = ('planar', 0, 0, 12)          # every part gets UVs, so brushed/grained finishes sample properly
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    thr = math.radians(smooth_angle)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if not e.is_manifold or (len(e.link_faces) == 2 and e.calc_face_angle(0) > thr):
            e.smooth = False
    if uv:
        mode = uv[0]
        layer = bm.loops.layers.uv.verify()
        for f in bm.faces:
            for l in f.loops:
                x, y, z = l.vert.co
                if mode == 'planar':
                    _, cx, cy, span = uv
                    l[layer].uv = ((x - cx) / span + 0.5, (y - cy) / span + 0.5)
                elif mode == 'cyl':
                    _, h0, h1 = uv
                    l[layer].uv = ((math.atan2(y, x) / TAU) % 1.0, (z - h0) / (h1 - h0))
    bm.to_mesh(me)
    bm.free()
    orient_outward(me)
    me.materials.clear()
    me.materials.append(MAT[mat] if isinstance(mat, str) else mat)
    return ob

# ---------------------------------------------------------------- 2D shape helpers (shapely)
def circle(r, cx=0.0, cy=0.0, seg=None):
    seg = seg or max(32, min(160, int(r * 14)))
    return Polygon([(cx + r * math.cos(a * TAU / seg), cy + r * math.sin(a * TAU / seg)) for a in range(seg)])

def ring(ro, ri, cx=0.0, cy=0.0, seg=None):
    return circle(ro, cx, cy, seg).difference(circle(ri, cx, cy, seg))

def capsule(a, b, w):
    return LineString([a, b]).buffer(w / 2, quad_segs=8)

def rounded(poly, r):
    """Round every convex and concave corner of a polygon by r."""
    return poly.buffer(-r, join_style=1, quad_segs=6).buffer(2 * r, join_style=1, quad_segs=6).buffer(-r, join_style=1, quad_segs=6)

def loops_of(geom):
    polys = [geom] if isinstance(geom, Polygon) else list(getattr(geom, 'geoms', []))
    out = []
    for p in polys:
        if p.is_empty: continue
        out.append(list(p.exterior.coords)[:-1])
        for i in p.interiors:
            out.append(list(i.coords)[:-1])
    return out

def solid(name, geom, depth, z0, mat, parent=None, loc=(0, 0, 0), bevel=0.0, bres=2, uv=None, smooth_angle=32):
    """Extrude a 2D shape (shapely geometry or list of loops) between z0 and z0+depth, with rounded edges."""
    loops = loops_of(geom) if not isinstance(geom, list) else geom
    cu = bpy.data.curves.new(name + '_cu', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    b = min(bevel, depth * 0.45)
    cu.extrude = max(depth / 2 - b, 1e-4)
    cu.bevel_depth = b
    cu.bevel_resolution = bres if b > 0 else 0
    cu.offset = -b
    for lp in loops:
        sp = cu.splines.new('POLY')
        sp.points.add(len(lp) - 1)
        for i, (x, y) in enumerate(lp):
            sp.points[i].co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    tmp = bpy.data.objects.new(name + '_tmp', cu)
    SC.collection.objects.link(tmp)
    me = evaluated_mesh(tmp)
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    me.transform(Matrix.Translation((0, 0, z0 + depth / 2)))
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    link(ob, parent)
    finish(ob, mat, smooth_angle, uv)
    return ob

def lathe(name, prof, mat, parent=None, seg=128, loc=(0, 0, 0), closed=False, axis='z', uv=None, smooth_angle=40):
    """Revolve a (r, h) profile about the z (or y) axis."""
    if mat == 'gilt' and uv is None:                  # textured gilt needs UVs; turned parts get plain polished gold
        mat = 'gilt_fill'
    bm = bmesh.new()
    rings = []
    for (r, h) in prof:
        ringv = []
        for j in range(seg):
            a = TAU * j / seg
            if axis == 'z':
                co = (r * math.cos(a), r * math.sin(a), h)
            else:
                co = (r * math.cos(a), h, r * math.sin(a))
            ringv.append(bm.verts.new(co))
        rings.append(ringv)
    count = len(prof) if closed else len(prof) - 1
    for i in range(count):
        A, B = rings[i], rings[(i + 1) % len(prof)]
        for j in range(seg):
            k = (j + 1) % seg
            vs = [A[j], A[k], B[k], B[j]]
            if len(set(vs)) >= 3:
                try: bm.faces.new(vs)
                except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    return bm_to_object(bm, name, mat, parent, loc, smooth_angle, uv)

def cyl(name, r, z0, z1, mat, parent=None, loc=(0, 0, 0), seg=None, chamfer=0.0):
    seg = seg or max(16, min(96, int(r * 48)))
    c = min(chamfer, r * 0.4, (z1 - z0) * 0.4)
    prof = [(0, z0), (r - c, z0), (r, z0 + c), (r, z1 - c), (r - c, z1), (0, z1)] if c else [(0, z0), (r, z0), (r, z1), (0, z1)]
    return lathe(name, prof, mat, parent, seg, loc)

def join(objs, name):
    """Merge several mesh objects (same parent) into one."""
    base = objs[0]
    ctx = {'active_object': base, 'object': base, 'selected_objects': objs, 'selected_editable_objects': objs}
    with bpy.context.temp_override(**ctx):
        bpy.ops.object.join()
    base.name = name
    return base

def signed_volume(me):
    v = 0.0
    me.calc_loop_triangles()
    co = [x.co for x in me.vertices]
    for t in me.loop_triangles:
        a, b, c = (co[i] for i in t.vertices)
        v += a.dot(b.cross(c))
    return v / 6.0

def orient_outward(me):
    """Make the whole shell face outwards: flip every face if the enclosed volume comes out negative."""
    if signed_volume(me) < 0:
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()

def boolean(target, cutter, op='DIFFERENCE'):
    mod = target.modifiers.new('bool', 'BOOLEAN')
    mod.operation = op
    mod.solver = 'EXACT'
    mod.object = cutter
    me = evaluated_mesh(target)
    target.modifiers.remove(mod)
    old = target.data
    target.data = me
    bpy.data.meshes.remove(old)
    orient_outward(me)                                   # booleans can leave the shell inside out
    cdata = cutter.data
    bpy.data.objects.remove(cutter)
    if cdata and cdata.users == 0: bpy.data.meshes.remove(cdata)
    return target

# ---------------------------------------------------------------- gear outlines
def pol(r, a, cx=0.0, cy=0.0): return (cx + r * math.cos(a), cy + r * math.sin(a))

def gear_outline(N, m, add=1.25, ded=1.6, tw=0.5, seg=3, phase=0.0):
    rp = m * N / 2; ra = rp + add * m; rr = rp - ded * m; p = TAU / N; h = tw * p / 2
    pts = []
    for i in range(N):
        c = phase + i * p
        pts += [pol(rr, c - p / 2), pol(rr, c - h), pol(rp, c - h)]
        for k in range(1, seg):
            u = -1 + 2 * k / seg
            pts.append(pol(rp + (ra - rp) * math.sqrt(1 - u * u), c + h * u))
        pts += [pol(rp, c + h), pol(rr, c + h)]
    return Polygon(pts), rp, ra, rr

def crossings(rin, rout, arms, w, phase=0.0):
    holes = []
    for j in range(arms):
        a0 = phase + j * TAU / arms; a1 = a0 + TAU / arms
        sector = Polygon([(0, 0)] + [pol(rout * 1.5, a0 + (a1 - a0) * t / 24) for t in range(25)])
        holes.append(sector)
    windows = unary_union(holes).intersection(ring(rout, rin))
    spokes = unary_union([capsule((0, 0), pol(rout * 1.2, phase + j * TAU / arms), w) for j in range(arms)])
    return rounded(windows.difference(spokes), min(0.12, w * 0.4))

def ratchet_outline(N, ra, depth):
    p = TAU / N; rr = ra - depth; pts = []
    for i in range(N):
        c = i * p
        pts += [pol(rr, c), pol(ra, c + p * 0.72), pol(ra - depth * 0.12, c + p * 0.82)]
    return Polygon(pts)

def wheel(name, parent, N, m, z0, t, mat='gilt', arms=5, rim=0.55, hub=0.75, armw=0.4, phase=0.0, bore=0.0, uv_span=None):
    g, rp, ra, rr = gear_outline(N, m, phase=phase)
    g = g.difference(crossings(hub, rr - rim, arms, armw, phase + 0.3))
    if bore: g = g.difference(circle(bore))
    return solid(name, g, t, z0, mat, parent, bevel=0.035, bres=1, uv=('planar', 0, 0, uv_span or 2 * ra))

def pinion(name, parent, N, m, z0, length, mat='steel', phase=0.0):
    g, *_ = gear_outline(N, m, add=0.95, ded=1.7, tw=0.38, seg=3, phase=phase)
    return solid(name, g, length, z0, mat, parent, bevel=0.02, bres=1)

def arbor(name, parent, z0, z1, r=0.17, pivot=0.09, mat='steel'):
    """Staff with conical shoulders and fine pivots at both ends."""
    prof = [(0, z0), (pivot, z0), (pivot, z0 + 0.3), (r, z0 + 0.45), (r, z1 - 0.45), (pivot, z1 - 0.3), (pivot, z1), (0, z1)]
    return lathe(name, prof, mat, parent, seg=20)

# ---------------------------------------------------------------- reusable small parts
def gold_chaton(name, parent, x, y, ztop, r=0.42):
    """Ruby in a raised gold chaton held by two blued screws, as on finer finished movements."""
    r *= 1.35
    rc = r * 2.15
    lathe(name + '_gold', [(r * 1.0, ztop - 0.1), (rc, ztop - 0.1), (rc, ztop + 0.08), (rc - 0.08, ztop + 0.14), (r * 1.08, ztop + 0.14)], 'gilt_fill', parent, seg=56, loc=(x, y, 0), closed=True)
    lathe(name + '_ruby', [(r * 0.2, ztop - 0.2), (r, ztop - 0.2), (r, ztop + 0.1), (r * 0.62, ztop + 0.15), (r * 0.3, ztop + 0.06), (r * 0.2, ztop + 0.06)], 'ruby', parent, seg=40, loc=(x, y, 0))
    for k, a in enumerate((math.radians(35), math.radians(215))):
        sx, sy = x + math.cos(a) * (rc + 0.32), y + math.sin(a) * (rc + 0.32)
        screw(f'{name}_screw{k}', parent, sx, sy, ztop + 0.16, r=0.36, shank=0.5, slot_angle=a)

def jewel(name, parent, x, y, ztop, r=0.42, side=+1, chaton=True):
    """Ruby with an oil sink, set into a polished chaton (pointing +z when side=+1)."""
    r *= 1.35
    s = side
    objs = []
    if chaton:
        objs.append(lathe(name + '_chaton', [(r * 0.98, ztop - s * 0.3), (r * 1.75, ztop - s * 0.3), (r * 1.75, ztop - s * 0.02), (r * 1.62, ztop + s * 0.03), (r * 1.02, ztop + s * 0.03)], 'steel', parent, seg=40, loc=(x, y, 0)))
    objs.append(lathe(name + '_ruby', [(r * 0.2, ztop - s * 0.32), (r, ztop - s * 0.32), (r, ztop - s * 0.02), (r * 0.62, ztop + s * 0.02), (r * 0.3, ztop - s * 0.06), (r * 0.2, ztop - s * 0.06)], 'ruby', parent, seg=40, loc=(x, y, 0)))
    return objs

def screw(name, parent, x, y, ztop, r=0.62, shank=1.4, slot_angle=None, mat='blued', side=1):
    """Slotted cheese-head screw: domed polished head, chamfer, cut slot, threaded shank. side=-1 points it down."""
    h = 0.36
    prof = [(0, 0.02), (r * 0.82, 0), (r, -0.07), (r, -h), (r * 0.5, -h)]
    z = -h
    for i in range(max(1, int(shank / 0.11))):           # thread crests
        prof += [(r * 0.5, z - 0.03), (r * 0.42, z - 0.07)]
        z -= 0.11
    prof += [(r * 0.36, z - 0.06), (0, z - 0.06)]
    prof = [(rr, ztop + side * zz) for rr, zz in prof]
    head = lathe(name, prof, mat, parent, seg=40, loc=(x, y, 0))
    ang = slot_angle if slot_angle is not None else (sum(map(ord, name)) * 0.37) % math.pi
    cut = affinity.rotate(Polygon([(-r * 1.3, -r * 0.13), (r * 1.3, -r * 0.13), (r * 1.3, r * 0.13), (-r * 1.3, r * 0.13)]), math.degrees(ang), origin=(0, 0))
    cz = ztop - 0.17 if side > 0 else ztop - 0.03
    cutter = solid(name + '_slot', cut, 0.2, cz, mat, parent, loc=(x, y, 0))
    boolean(head, cutter)
    finish(head, mat)
    return head

# ---------------------------------------------------------------- text
def font(fname):
    path = os.path.join(FONTS, fname)
    return bpy.data.fonts.load(path, check_existing=True) if os.path.exists(path) else None

TEXT = {'res': 8, 'simplify': 0.005}
def text_obj(name, body, size, depth, fnt, align='CENTER', res=None):
    cu = bpy.data.curves.new(name, 'FONT')
    cu.body = body
    if fnt: cu.font = fnt
    cu.size = size
    cu.extrude = depth / 2
    cu.align_x = align
    cu.align_y = 'CENTER'
    cu.resolution_u = res or TEXT['res']
    ob = bpy.data.objects.new(name, cu)
    SC.collection.objects.link(ob)
    me = evaluated_mesh(ob)
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    mo = bpy.data.objects.new(name, me)
    SC.collection.objects.link(mo)
    return mo

def text_on_arc(name, body, size, depth, fnt, radius, center_angle, cx=0.0, cy=0.0, outward=False, spacing=0.06):
    """Lay characters along an arc. Reads left to right when seen from +z; tops point to the centre unless outward."""
    chars = []
    widths = []
    for i, ch in enumerate(body):
        if ch == ' ':
            chars.append(None); widths.append(size * 0.32); continue
        o = text_obj(f'{name}_{i}', ch, size, depth, fnt)
        xs = [v.co.x for v in o.data.vertices]
        w = (max(xs) - min(xs)) if xs else size * 0.5
        o.data.transform(Matrix.Translation((-(max(xs) + min(xs)) / 2 if xs else 0, 0, 0)))
        chars.append(o); widths.append(w)
    total = sum(widths) + spacing * size * (len(body) - 1)
    arc = total / radius
    # bottom-of-circle text reads left to right going counter-clockwise; top-of-circle text clockwise
    direction = 1 if not outward else -1
    a = center_angle - direction * arc / 2
    placed = []
    for o, w in zip(chars, widths):
        step = (w + spacing * size) / radius
        mid = a + direction * (w / 2) / radius
        if o is not None:
            rot = mid + (math.pi / 2 if direction > 0 else -math.pi / 2)
            m = Matrix.Translation((cx + radius * math.cos(mid), cy + radius * math.sin(mid), 0)) @ Matrix.Rotation(rot, 4, 'Z')
            o.data.transform(m)
            placed.append(o)
        a += direction * step
    if not placed: return None
    with bpy.context.temp_override(active_object=placed[0], object=placed[0], selected_objects=placed, selected_editable_objects=placed):
        bpy.ops.object.join()
    placed[0].name = name
    return placed[0]

def fix_normals(me):
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()

def engrave(target, txt, ztop, depth=0.07, fill_mat='gilt_fill', side=1):
    """Cut text into the face of target at height ztop (facing +z, or -z when side=-1) and leave a recessed gilt fill."""
    me = txt.data
    zs = [v.co.z for v in me.vertices]
    mid = (min(zs) + max(zs)) / 2
    for v in me.vertices:
        hi = v.co.z > mid
        v.co.z = ztop + side * (0.2 if hi else -depth)
    fix_normals(me)
    fill = bpy.data.objects.new(txt.name + '_fill', me.copy())
    SC.collection.objects.link(fill)
    for v in fill.data.vertices:
        out = side * (v.co.z - ztop) > 0
        v.co.z = ztop - side * (depth * 0.35 if out else depth * 0.98)
    fix_normals(fill.data)
    # target is in its parent's frame; text is built in the same frame
    tw = target.matrix_world.copy()
    txt.matrix_world = tw
    fill.parent = target.parent
    fill.matrix_world = tw
    before = (len(target.data.vertices), round(signed_volume(target.data), 2))
    cut_vol = signed_volume(txt.data)
    orient_outward(txt.data)
    boolean(target, txt)
    print('ENGRAVE', target.name, 'cutter_vol', round(cut_vol, 3), 'before', before, 'after', (len(target.data.vertices), round(signed_volume(target.data), 2)))
    finish(target, target.data.materials[0] if target.data.materials else 'rhodium', uv=None)
    finish(fill, fill_mat, smooth_angle=20)
    return fill


def mesh_geom(ob):
    """Union of a flat mesh's triangles as a shapely geometry (in the object's mesh coordinates)."""
    me = ob.data
    me.calc_loop_triangles()
    tris = []
    for t in me.loop_triangles:
        pts = [tuple(me.vertices[i].co.xy) for i in t.vertices]
        p = Polygon(pts)
        if p.area > 1e-7: tris.append(p.buffer(1e-5))
    data = ob.data
    bpy.data.objects.remove(ob)
    if data.users == 0: bpy.data.meshes.remove(data)
    return unary_union(tris).buffer(-1e-5).simplify(TEXT['simplify'], preserve_topology=True)

def text_geom(body, size, fnt, rot=0.0, at=(0, 0)):
    g = mesh_geom(text_obj('tg', body, size, 0.0, fnt))
    g = affinity.rotate(g, rot, origin=(0, 0), use_radians=True)
    return affinity.translate(g, *at)

def arc_geom(body, size, fnt, radius, center_angle, outward=False):
    ob = text_on_arc('ag', body, size, 0.0, fnt, radius, center_angle, outward=outward)
    return mesh_geom(ob) if ob else Polygon()

def weighted_bevel(ob, outline, width, letter_ratio=0.15, segments=3):
    """Round the outer outline edges by `width` but only break the edges of cut lettering (letter_ratio * width)."""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    lay = bm.edges.layers.float.get('bevel_weight_edge') or bm.edges.layers.float.new('bevel_weight_edge')
    ext = outline.exterior if isinstance(outline, Polygon) else unary_union(outline).boundary
    for e in bm.edges:
        if len(e.link_faces) != 2 or e.calc_face_angle(0) < math.radians(50):
            e[lay] = 0.0; continue
        mid = (e.verts[0].co + e.verts[1].co) / 2
        e[lay] = 1.0 if ext.distance(Point(mid.x, mid.y)) < 0.02 else letter_ratio
    bm.to_mesh(me); bm.free()
    mod = ob.modifiers.new('bevel', 'BEVEL')
    mod.width = width; mod.segments = segments; mod.limit_method = 'WEIGHT'; mod.profile = 0.5
    mod.harden_normals = False
    new = evaluated_mesh(ob)
    ob.modifiers.remove(mod)
    old = ob.data; ob.data = new; bpy.data.meshes.remove(old)
    finish(ob, new.materials[0] if new.materials else 'rhodium')

def beautify_flat(ob):
    """Re-triangulate flat faces into well-shaped triangles. Filling a face full of letter-shaped holes leaves
    long slivers running to the outline, which shade as visible bands."""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    flat = [f for f in bm.faces if abs(f.normal.z) > 0.999]
    bmesh.ops.triangulate(bm, faces=flat)
    flat = [f for f in bm.faces if abs(f.normal.z) > 0.999]
    edges = list({e for f in flat for e in f.edges if all(abs(lf.normal.z) > 0.999 for lf in e.link_faces) and len(e.link_faces) == 2})
    bmesh.ops.beautify_fill(bm, faces=flat, edges=edges)
    bm.to_mesh(me); bm.free()

def prism(name, geom, z0, z1, mat, parent, uv=None):
    """Straight extrusion of a 2D shape with a constrained-Delaunay triangulated top and bottom:
    no long slivers, so fine lettering stays crack-free and shades evenly."""
    import shapely
    bm = bmesh.new()
    vt, vb = {}, {}
    def V(store, x, y, z):
        k = (round(x, 5), round(y, 5))
        if k not in store: store[k] = bm.verts.new((x, y, z))
        return store[k]
    polys = [geom] if isinstance(geom, Polygon) else [g for g in getattr(geom, 'geoms', []) if isinstance(g, Polygon)]
    for poly in polys:
        poly = shapely.set_precision(poly, 1e-5)
        for t in shapely.constrained_delaunay_triangles(poly).geoms:
            c = list(t.exterior.coords)[:3]
            if Polygon(c).area < 1e-9: continue
            if Polygon(c).exterior.is_ccw is False: c = c[::-1]
            try: bm.faces.new([V(vt, x, y, z1) for x, y in c])
            except ValueError: pass
            try: bm.faces.new([V(vb, x, y, z0) for x, y in c[::-1]])
            except ValueError: pass
        for ring_ in [poly.exterior, *poly.interiors]:
            pts = list(ring_.coords)[:-1]
            for i in range(len(pts)):
                (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]
                try: bm.faces.new([V(vb, x0, y0, z0), V(vb, x1, y1, z0), V(vt, x1, y1, z1), V(vt, x0, y0, z1)])
                except ValueError: pass
    return bm_to_object(bm, name, mat, parent, smooth_angle=32, uv=uv)

def engraved_solid(name, outline, letters, z0, z1, depth, mat, parent, bevel=0.14, uv=None, fill_mat='gilt_fill'):
    """A plate whose top face carries cut lettering: a lower slab, a top layer with the letters removed,
    and a recessed gilt fill. Built from exact 2D shapes, no booleans."""
    letters = letters.intersection(outline.buffer(-0.25))
    top_t = depth + 0.3
    lower = solid(name + '_core', outline, (z1 - depth) - z0, z0, mat, parent, bevel=min(bevel, 0.06), bres=2, uv=uv)
    upper = prism(name, outline.difference(letters.buffer(0.004)), z1 - top_t, z1, mat, parent, uv=uv)
    weighted_bevel(upper, outline, bevel, letter_ratio=0.0)
    finish(upper, mat, uv=uv)
    fill = prism(name + '_fill', letters.buffer(-0.01), z1 - depth, z1 - depth * 0.28, fill_mat, parent)
    return upper, lower, fill

# ================================================================ BUILD
ROOT = empty('WATCH')
MOV = empty('MOVEMENT', ROOT)
FRONT = empty('FRONT', ROOT)
CASE = empty('CASE', ROOT)
F_CINZEL = font('Cinzel-Regular.ttf') or font('Cinzel[wght].ttf')
F_SERIF = font('EBGaramond-Regular.ttf') or font('EBGaramond[wght].ttf')

# ---------------------------------------------------------------- pillar plate
def build_plate():
    s = slot('plate', MOV)
    g = circle(R, seg=256)
    # pillar holes, case screw holes and the stem groove opening
    for hx, hy in [(0.657, 0.667), (-0.725, -0.592)]:
        g = g.difference(circle(0.55, *n(hx, hy)))
    plate = solid('plate', g, 1.3, -1.3, 'plate_perlage', s, bevel=0.16, bres=3, uv=('planar', 0, 0, 9.2))
    # recesses on the bridge side: balance well and barrel well (thin steps read as machined pockets)
    solid('plate_balance_step', ring(6.95, 6.55, *POS['balance']), 0.05, -0.01, 'rhodium', s, bevel=0.015)
    solid('plate_edge_step', ring(R - 0.45, R - 0.65), 0.04, -0.005, 'rhodium', s, bevel=0.01)
    for k in ['center', 'third', 'fourth', 'escape', 'pallet', 'balance']:
        jewel('plate_jewel_' + k, s, *POS[k], 0.05, 0.36 if k == 'balance' else 0.3 if k == 'pallet' else 0.38)
    screw('setting_lever_screw', s, *n(-0.118, 0.903), 0.36, r=0.55, shank=0.9)
    # banking pins limit the pallet fork's swing
    P_, B_ = POS['pallet'], POS['balance']
    L_ = dist(P_, B_); u_ = ((B_[0] - P_[0]) / L_, (B_[1] - P_[1]) / L_); v_ = (-u_[1], u_[0])
    for k, sgn in enumerate((1, -1)):
        bx, by = P_[0] + u_[0] * 1.6 + v_[0] * 0.75 * sgn, P_[1] + u_[1] * 1.6 + v_[1] * 0.75 * sgn
        lathe(f'banking_pin_{k}', [(0, 0.0), (0.25, 0.0), (0.25, 0.9), (0.2, 1.0), (0, 1.0)], 'steel', s, seg=16, loc=(bx, by, 0))
    # casing clamps and their screws at the edge
    for i, ang in enumerate([math.radians(150), math.radians(-30)]):
        cx, cy = pol(R - 1.2, ang)
        clamp = capsule(pol(R - 2.3, ang), pol(R + 0.6, ang), 1.6)
        solid(f'case_clamp_{i}', clamp, 0.35, 0.0, 'steel_satin', s, bevel=0.06)
        screw(f'case_clamp_screw_{i}', s, *pol(R - 2.2, ang), 0.35 + 0.36, r=0.55)
    return s

# ---------------------------------------------------------------- barrel
def build_barrel():
    s = slot('barrel', MOV, *POS['barrel'])
    r = rotor('barrel', s)
    g, rp, ra, rr = gear_outline(TRAIN['barrel'], M['barrel'])
    solid('barrel_teeth', g.difference(circle(rr - 0.5)), 0.42, 0.95, 'gilt', r, bevel=0.03, bres=1, uv=('planar', 0, 0, 16))
    lathe('barrel_drum', [(rr - 0.25, 0.15), (rr - 0.25, 1.37), (rr - 0.55, 1.37), (rr - 0.55, 0.32), (1.1, 0.32), (1.1, 0.15)], 'gilt', r, seg=160, closed=True)
    lid = slot('barrelLid', MOV, *POS['barrel'])
    lr = rotor('barrelLid', lid)
    solid('barrel_lid', ring(rr - 0.52, 1.0), 0.08, 1.3, 'gilt', lr, bevel=0.02, uv=('planar', 0, 0, 14))
    # mainspring: a flat steel spiral coiled round the arbor
    sp = slot('mainspring', MOV, *POS['barrel'])
    bm = bmesh.new()
    turns, r0, r1, z0, z1, th = 9.5, 1.15, rr - 0.75, 0.38, 1.22, 0.07
    N = int(turns * 64)
    prev = None
    for i in range(N + 1):
        t = i / N
        a = t * turns * TAU
        rad = r0 + (r1 - r0) * t ** 0.85
        c, s_ = math.cos(a), math.sin(a)
        ring_ = [bm.verts.new((c * (rad - th / 2), s_ * (rad - th / 2), z0)), bm.verts.new((c * (rad + th / 2), s_ * (rad + th / 2), z0)),
                 bm.verts.new((c * (rad + th / 2), s_ * (rad + th / 2), z1)), bm.verts.new((c * (rad - th / 2), s_ * (rad - th / 2), z1))]
        if prev:
            for k in range(4):
                bm.faces.new([prev[k], prev[(k + 1) % 4], ring_[(k + 1) % 4], ring_[k]])
        else:
            bm.faces.new(ring_)
        prev = ring_
    bm.faces.new(list(reversed(prev)))
    bm_to_object(bm, 'mainspring', 'steel_satin', sp, smooth_angle=60)
    a = slot('barrelArbor', MOV, *POS['barrel'])
    lathe('barrel_arbor', [(0, 0.0), (0.5, 0.0), (0.5, 0.2), (0.95, 0.2), (0.95, 1.4), (0.6, 1.5), (0.6, 2.95), (0, 2.95)], 'steel', a, seg=32)
    solid('barrel_arbor_square', Polygon([(-0.55, -0.55), (0.55, -0.55), (0.55, 0.55), (-0.55, 0.55)]), 0.35, 2.95, 'steel', a, bevel=0.05)

# ---------------------------------------------------------------- going train
def train_wheel(name, pos, wteeth, wm, pteeth, pm, wz, pz, plen, arms, wt=0.24, arbor_z=(0.05, 2.95), phase=0.0):
    s = slot(name, MOV, *pos)
    r = rotor(name, s)
    wheel(name + '_wheel', r, wteeth, wm, wz, wt, arms=arms, phase=phase)
    pinion(name + '_pinion', r, pteeth, pm, pz, plen, phase=phase)
    arbor(name + '_arbor', r, *arbor_z)
    lathe(name + '_collet', [(0.18, wz - 0.08), (0.62, wz - 0.08), (0.62, wz - 0.02), (0.5, wz + wt + 0.04), (0.42, wz + wt + 0.16), (0.18, wz + wt + 0.16)], 'steel', r, seg=32, closed=True)
    return s

def build_train():
    train_wheel('center', POS['center'], TRAIN['center'], M['center'], TRAIN['centerPinion'], M['barrel'], 1.45, 0.88, 0.52, 5, arbor_z=(-3.05, 2.95))
    train_wheel('third', POS['third'], TRAIN['third'], M['third'], TRAIN['thirdPinion'], M['center'], 1.85, 1.38, 0.4, 4)
    train_wheel('fourth', POS['fourth'], TRAIN['fourth'], M['fourth'], TRAIN['fourthPinion'], M['third'], 1.15, 1.8, 0.4, 4, arbor_z=(-2.95, 2.95))
    # escape wheel: 15 Swiss club teeth
    s = slot('escape', MOV, *POS['escape'])
    r = rotor('escape', s)
    re, rr = 2.55, 1.82
    p = TAU / 15
    pts = []
    for i in range(15):
        b = -i * p
        pts += [pol(rr, b), pol(rr + 0.35, b - 0.16 * p), pol(re - 0.2, b - 0.4 * p), pol(re, b - 0.56 * p), pol(rr + 0.12, b - 0.26 * p), pol(rr, b - 0.3 * p)]
    g = Polygon(pts).buffer(0).difference(crossings(0.42, rr - 0.28, 4, 0.22, 0.4))
    solid('escape_wheel', g, 0.2, 0.35, 'steel', r, bevel=0.025, bres=1)
    pinion('escape_pinion', r, TRAIN['escapePinion'], M['fourth'], 1.08, 0.42)
    arbor('escape_arbor', r, 0.05, 2.95, r=0.15)
    lathe('escape_collet', [(0.15, 0.28), (0.42, 0.28), (0.42, 0.62), (0.15, 0.62)], 'steel', r, seg=24, closed=True)
    return re

# ---------------------------------------------------------------- pallet fork
def build_pallet(re=2.55):
    """Swiss lever: a crescent anchor carrying the two ruby pallets round the escape wheel,
    a tapered lever out to a horned fork, and a guard pin."""
    P, E, B = POS['pallet'], POS['escape'], POS['balance']
    s = slot('pallet', MOV, *P)
    r = rotor('pallet', s)
    L = dist(B, P)
    u = ((B[0] - P[0]) / L, (B[1] - P[1]) / L); v = (-u[1], u[0])
    toE = math.atan2(P[1] - E[1], P[0] - E[0])           # from the escape centre towards the pallet arbor
    Ex, Ey = E[0] - P[0], E[1] - P[1]                   # escape centre in pallet coordinates
    span = math.pi / 6
    stones = []
    for sgn in (1, -1):
        a = toE + sgn * span
        d = (math.cos(a), math.sin(a))
        tip = (Ex + d[0] * (re - 0.12), Ey + d[1] * (re - 0.12))
        root = (Ex + d[0] * (re + 0.85), Ey + d[1] * (re + 0.85))
        stones.append((tip, root, a))
    # anchor crescent: an arc band round the escape wheel joining both pallet roots, tied back to the arbor
    arc = [(Ex + math.cos(toE + t) * (re + 0.95), Ey + math.sin(toE + t) * (re + 0.95)) for t in [(-span - 0.08) + (2 * span + 0.16) * k / 24 for k in range(25)]]
    crescent = LineString(arc).buffer(0.38, quad_segs=10)
    mid = arc[12]
    neck = Polygon([(-v[0] * 0.42, -v[1] * 0.42), (v[0] * 0.42, v[1] * 0.42), (mid[0] + v[0] * 0.3, mid[1] + v[1] * 0.3), (mid[0] - v[0] * 0.3, mid[1] - v[1] * 0.3)])
    # lever: tapered bar to the fork, with horns and a notch for the impulse pin
    fl = L - 0.62 - 0.38
    F = (u[0] * fl, u[1] * fl)
    lever = Polygon([(v[0] * 0.3, v[1] * 0.3), (F[0] + v[0] * 0.2, F[1] + v[1] * 0.2), (F[0] - v[0] * 0.2, F[1] - v[1] * 0.2), (-v[0] * 0.3, -v[1] * 0.3)])
    horns = []
    for sgn in (1, -1):
        h0 = (F[0] + v[0] * 0.12 * sgn, F[1] + v[1] * 0.12 * sgn)
        h1 = (F[0] + u[0] * 0.62 + v[0] * 0.34 * sgn, F[1] + u[1] * 0.62 + v[1] * 0.34 * sgn)
        horns.append(LineString([h0, h1]).buffer(0.12, quad_segs=6))
    notch = LineString([F, (F[0] + u[0] * 1.0, F[1] + u[1] * 1.0)]).buffer(0.13, quad_segs=6)
    body = unary_union([circle(0.55), crescent, neck, lever, *horns]).difference(notch)
    for tip, root, a in stones:                         # slots the pallet stones are shellacked into
        mid_ = ((tip[0] + root[0]) / 2, (tip[1] + root[1]) / 2)
        sl = affinity.rotate(Polygon([(-0.7, -0.14), (0.7, -0.14), (0.7, 0.14), (-0.7, 0.14)]), math.degrees(a), origin=(0, 0))
        body = body.difference(affinity.translate(sl, *mid_))
    body = rounded(body.difference(circle(0.14)), 0.05)
    solid('pallet_fork', body, 0.24, 0.36, 'steel', r, bevel=0.04, bres=2)
    for i, (tip, root, a) in enumerate(stones):
        ln = dist(tip, root)
        stone = affinity.rotate(Polygon([(-ln / 2, -0.13), (ln / 2, -0.13), (ln / 2 + 0.06, 0.06), (ln / 2 - 0.02, 0.13), (-ln / 2, 0.13)]), math.degrees(a), origin=(0, 0))
        stone = affinity.translate(stone, (tip[0] + root[0]) / 2, (tip[1] + root[1]) / 2)
        solid(f'pallet_stone_{i}', stone, 0.3, 0.33, 'ruby', r, bevel=0.03)
    arbor('pallet_arbor', r, 0.05, 1.32, r=0.14)
    lathe('pallet_guard_pin', [(0, 0.2), (0.06, 0.2), (0.06, 0.78), (0, 0.78)], 'steel', r, seg=12, loc=(F[0] - u[0] * 0.2, F[1] - u[1] * 0.2, 0))
    return u

# ---------------------------------------------------------------- balance
def build_balance(u):
    s = slot('balance', MOV, *POS['balance'])
    r = rotor('balance', s)
    ro, ri = 6.1, 5.62
    solid('balance_rim', ring(ro, ri, seg=200), 0.5, 1.8, 'balance', r, bevel=0.035, bres=2)
    arms = [circle(0.8)]
    for i in range(3):
        a = math.pi / 2 + i * TAU / 3
        arms.append(capsule(pol(0.4, a), pol(ri + 0.1, a), 0.46))
    solid('balance_arms', unary_union(arms).difference(circle(0.14)), 0.2, 1.95, 'balance', r, bevel=0.04)
    # timing screws (gold) in the rim
    for i in range(14):
        a = i / 14 * TAU + 0.11
        ob = lathe(f'balance_screw_{i}', [(0, 0), (0.22, 0), (0.24, 0.05), (0.24, 0.36), (0.2, 0.42), (0, 0.42)], 'gilt', r, seg=16)
        ob.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))                 # screw axis pointing radially outwards
        ob.data.transform(Matrix.Rotation(a, 4, 'Z'))
        ob.data.transform(Matrix.Translation((math.cos(a) * (ro - 0.05), math.sin(a) * (ro - 0.05), 2.05)))
        orient_outward(ob.data)
    lathe('balance_staff', [(0, 0.0), (0.06, 0.0), (0.06, 0.25), (0.15, 0.38), (0.15, 3.25), (0.06, 3.4), (0.06, 3.62), (0, 3.62)], 'steel', r, seg=20)
    lathe('balance_roller', [(0.15, 0.36), (1.0, 0.36), (1.02, 0.4), (1.02, 0.54), (0.98, 0.58), (0.15, 0.58)], 'steel', r, seg=64, closed=True)
    lathe('balance_safety_roller', [(0.15, 0.6), (0.56, 0.6), (0.56, 0.74), (0.15, 0.74)], 'steel', r, seg=40, closed=True)
    lathe('balance_impulse_pin', [(0, 0.16), (0.11, 0.16), (0.11, 0.6), (0, 0.6)], 'ruby', r, seg=16, loc=(-u[0] * 0.62, -u[1] * 0.62, 0))
    lathe('hairspring_collet', [(0.15, 2.32), (0.56, 2.32), (0.56, 2.52), (0.15, 2.52)], 'steel', r, seg=32, closed=True)
    # stud for the hairspring outer end (the spring itself is animated in the page)
    outer = 12.5 * TAU
    lathe('hairspring_stud', [(0, 2.36), (0.2, 2.36), (0.24, 2.42), (0.24, 2.9), (0.3, 2.95), (0.3, 3.05), (0, 3.05)], 'steel', s, seg=20, loc=(math.cos(outer) * 3.72, math.sin(outer) * 3.72, 0))

# ---------------------------------------------------------------- bridges
def rim_arc(a0, a1, rr=0.985, steps=64):
    return [(math.cos(math.radians(a0 + (a1 - a0) * i / steps)) * rr * R, math.sin(math.radians(a0 + (a1 - a0) * i / steps)) * rr * R) for i in range(steps + 1)]

SCREW_POS = {
    'scrBB1': n(-0.365, 0.772), 'scrBB2': n(0.435, 0.611), 'scrBB3': n(-0.635, -0.412),
    'scrTB1': n(-0.44, -0.684), 'scrTB2': n(0.395, -0.77), 'scrCock': n(0.836, 0.189),
    'scrPB1': n(0.285, -0.535), 'scrPB2': n(0.47, -0.33),
}

def countersink(geom, pts, r=0.66):
    """Screw holes through a bridge outline."""
    for p in pts: geom = geom.difference(circle(r * 0.55, *p))
    return geom

def bridge_screw_seats(name, parent, pts, ztop, r=0.66):
    # polished countersink rings around the screws
    for i, p in enumerate(pts):
        solid(f'{name}_seat_{i}', ring(r + 0.18, r * 0.9, *p), 0.04, ztop - 0.01, 'steel', parent, bevel=0.012)

def build_bridges():
    # barrel bridge
    pts = rim_arc(55, 216) + [n(-0.655, -0.575), n(-0.21, -0.152), n(0.078, -0.122), n(0.565, 0.31), n(0.565, 0.8)]
    g = rounded(Polygon(pts), 0.5)
    g = countersink(g, [SCREW_POS['scrBB1'], SCREW_POS['scrBB2'], SCREW_POS['scrBB3']])
    g = g.difference(circle(1.0, *POS['barrel'])).difference(circle(0.85, *POS['crownW']))
    s = slot('barrelBridge', MOV)
    letters = Polygon()
    if F_CINZEL:
        letters = unary_union([
            text_geom('SWISS', 0.95, F_CINZEL, 0.78, n(-0.47, -0.33)),
            text_geom('SEVENTEEN', 0.85, F_CINZEL, 0.68, n(0.33, 0.43)),
            text_geom('17  JEWELS', 0.85, F_CINZEL, 0.68, n(0.38, 0.33)),
        ])
    engraved_solid('barrel_bridge', g, letters, BRIDGE_Z[0], BRIDGE_Z[1], 0.08, 'bridge_cotes', s, uv=('planar', 0, 0, 40))
    gold_chaton('bb_jewel_center', s, *POS['center'], BRIDGE_Z[1])
    bridge_screw_seats('bb', s, [SCREW_POS['scrBB1'], SCREW_POS['scrBB2'], SCREW_POS['scrBB3']], BRIDGE_Z[1])

    # train wheel bridge, engraved TIME TICKS DOWN along its lower edge
    pts = [n(-0.2, -0.17), n(0.085, -0.142), n(0.25, -0.36), n(0.4, -0.62), n(0.49, -0.83)] + rim_arc(-61, -128) + [n(-0.64, -0.59)]
    g = rounded(Polygon(pts), 0.5)
    g = countersink(g, [SCREW_POS['scrTB1'], SCREW_POS['scrTB2']])
    s = slot('trainBridge', MOV)
    letters = Polygon()
    if F_CINZEL:
        letters = unary_union([
            arc_geom('TIME TICKS DOWN', 1.05, F_CINZEL, 15.55, math.radians(-92.5)),
            arc_geom('No 6497 . 1', 0.5, F_CINZEL, 13.9, math.radians(-92.5)),
        ])
    engraved_solid('train_bridge', g, letters, BRIDGE_Z[0], BRIDGE_Z[1], 0.09, 'bridge_cotes', s, uv=('planar', 0, 0, 40))
    for k in ['third', 'fourth', 'escape']:
        gold_chaton('tb_jewel_' + k, s, *POS[k], BRIDGE_Z[1], 0.4)
    bridge_screw_seats('tb', s, [SCREW_POS['scrTB1'], SCREW_POS['scrTB2']], BRIDGE_Z[1])

    # pallet bridge
    A, Bp = SCREW_POS['scrPB1'], SCREW_POS['scrPB2']
    s = slot('palletBridge', MOV)
    g = countersink(capsule(A, Bp, 2.1), [A, Bp], 0.5)
    solid('pallet_bridge', g, 0.5, 0.82, 'bridge_cotes', s, bevel=0.1, bres=2, uv=('planar', 0, 0, 40))
    jewel('pb_jewel', s, *POS['pallet'], 1.32, 0.3)

    # balance cock with Incabloc and ETACHRON regulator
    B = POS['balance']
    pts = rim_arc(30, -4)
    end = [(B[0] + math.cos(math.radians(-60 - 180 * i / 24)) * 1.9, B[1] + math.sin(math.radians(-60 - 180 * i / 24)) * 1.9) for i in range(25)]
    g = rounded(Polygon(pts + [n(0.64, -0.29)] + end[::-1] + [n(0.6, -0.12)]).buffer(0), 0.35)
    g = countersink(g, [SCREW_POS['scrCock']])
    s = slot('cock', MOV)
    solid('balance_cock', g, COCK_Z[1] - COCK_Z[0], COCK_Z[0], 'bridge_cotes', s, bevel=0.14, bres=3, uv=('planar', 0, 0, 40))
    bridge_screw_seats('cock', s, [SCREW_POS['scrCock']], COCK_Z[1])
    lathe('cock_incabloc_setting', [(0.5, COCK_Z[1] - 0.02), (1.22, COCK_Z[1] - 0.02), (1.22, COCK_Z[1] + 0.1), (1.12, COCK_Z[1] + 0.16), (0.5, COCK_Z[1] + 0.16)], 'steel', s, seg=48, loc=(*B, 0), closed=True)
    jewel('cock_jewel', s, *B, COCK_Z[1] + 0.14, 0.32, chaton=False)
    lyre = ring(0.9, 0.72, *B).difference(Polygon([(B[0] + 0.0, B[1] - 0.25), (B[0] + 1.2, B[1] - 0.6), (B[0] + 1.2, B[1] + 0.6), (B[0], B[1] + 0.25)]))
    solid('incabloc_spring', lyre, 0.06, COCK_Z[1] + 0.16, 'steel', s, bevel=0.015)
    ia = math.radians(62)
    tipx, tipy = B[0] + math.cos(ia) * 8.2, B[1] + math.sin(ia) * 8.2
    index = unary_union([capsule(B, (tipx, tipy), 0.42), ring(1.3, 1.02, *B), circle(0.3, tipx, tipy)])
    solid('regulator_index', index, 0.13, COCK_Z[1] + 0.02, 'steel', s, bevel=0.03)
    # curb pins: two pins hanging from the regulator through the cock, bracketing the hairspring's outer coil
    for k, off in enumerate((-0.11, 0.11)):
        px, py = B[0] + math.cos(ia) * 3.62 - math.sin(ia) * off, B[1] + math.sin(ia) * 3.62 + math.cos(ia) * off
        lathe(f'curb_pin_{k}', [(0, 2.3), (0.05, 2.3), (0.05, COCK_Z[1]), (0, COCK_Z[1])], 'steel', s, seg=12, loc=(px, py, 0))
    # swan-neck fine regulator: an S-shaped spring pressing the index against a micrometer screw
    ux, uy = math.cos(ia), math.sin(ia); vx, vy = -uy, ux
    path = []
    for i in range(41):
        t_ = i / 40
        along = 2.2 + 4.6 * t_
        lat = 1.25 + 0.55 * math.sin(t_ * math.pi * 1.5) * (1 - t_ * 0.4)
        path.append((B[0] + ux * along + vx * lat, B[1] + uy * along + vy * lat))
    swan = unary_union([LineString(path).buffer(0.16, quad_segs=8), circle(0.62, *path[0]), circle(0.24, *path[-1])])
    solid('swan_neck_spring', swan, 0.1, COCK_Z[1] + 0.005, 'steel', s, bevel=0.025)
    screw('swan_neck_foot_screw', s, *path[0], COCK_Z[1] + 0.32, r=0.42, shank=0.6)
    mx, my = B[0] + ux * 6.2 - vx * 0.95, B[1] + uy * 6.2 - vy * 0.95
    screw('micrometer_screw', s, mx, my, COCK_Z[1] + 0.34, r=0.4, shank=0.6, slot_angle=ia)
    # stud carrier (ETACHRON)
    sa = math.radians(-30)
    sc = unary_union([ring(1.55, 1.36, *B).intersection(Polygon([B, pol(4, sa - 0.5, *B), pol(4, sa + 0.5, *B)])), capsule(pol(1.45, sa, *B), pol(3.1, sa, *B), 0.55)])
    solid('stud_carrier', sc, 0.12, COCK_Z[1] + 0.02, 'steel_satin', s, bevel=0.025)
    # regulator scale and +/- engraved on the cock
    ticks = []
    for i in range(-6, 7):
        a = ia + i * 0.03
        r0, r1 = 7.05, (7.9 if i % 3 == 0 else 7.5)
        ticks.append(LineString([pol(r0, a, *B), pol(r1, a, *B)]).buffer(0.035))
    solid('regulator_scale', unary_union(ticks), 0.03, COCK_Z[1] - 0.005, 'steel_dark', s)
    if F_CINZEL:
        for ch, off in (('+', 0.24), ('-', -0.24)):
            t = text_obj(f'reg_{ch}', ch, 0.9, 0.06, F_CINZEL)
            t.data.transform(Matrix.Translation((*pol(8.6, ia + off, *B), COCK_Z[1] + 0.01)))
            t.parent = s
            finish(t, 'steel_dark')

# ---------------------------------------------------------------- winding wheels
def build_winding():
    s = slot('ratchet', MOV, *POS['barrel'])
    r = rotor('ratchet', s)
    g = ratchet_outline(60, 6.95, 0.42).difference(circle(1.05))
    solid('ratchet_wheel', g, WIND_Z[1] - WIND_Z[0], WIND_Z[0], 'steel_sunburst', r, bevel=0.04, bres=1, uv=('planar', 0, 0, 16))
    s = slot('crownWheel', MOV, *POS['crownW'])
    r = rotor('crownWheel', s)
    g, *_ = gear_outline(44, 2 * 4.55 / 44, add=1.1, ded=1.4, tw=0.48, seg=4)
    solid('crown_wheel', g.difference(circle(1.0)), 0.3, WIND_Z[0], 'steel_sunburst', r, bevel=0.04, bres=1, uv=('planar', 0, 0, 16))
    lathe('crown_wheel_ring', [(0.55, WIND_Z[0] - 0.12), (1.35, WIND_Z[0] - 0.12), (1.35, WIND_Z[0] + 0.32), (0.55, WIND_Z[0] + 0.32)], 'steel', s, seg=40, closed=True)
    # click and click spring
    Br = POS['barrel']; pa, ta = math.radians(-126), math.radians(-100)
    pivot = pol(8.9, pa, *Br); tip = pol(6.75, ta, *Br)
    s = slot('click', MOV)
    claw = unary_union([capsule(pivot, tip, 0.75), circle(1.05, *pivot)]).difference(circle(0.32, *pivot))
    solid('click', claw, 0.3, WIND_Z[0], 'steel', s, bevel=0.05)
    spring = ring(2.62, 2.38, *pivot).intersection(Polygon([pivot] + [pol(4, pa + 0.2 + 0.95 * t / 12, *pivot) for t in range(13)]))
    solid('click_spring', spring, 0.22, WIND_Z[0], 'steel', s, bevel=0.04)
    return pivot

# ---------------------------------------------------------------- screws
def build_screws(click_pivot):
    sp = dict(SCREW_POS)
    tops = {k: BRIDGE_Z[1] + 0.36 for k in sp}
    tops['scrCock'] = COCK_Z[1] + 0.36
    tops['scrPB1'] = tops['scrPB2'] = 1.32 + 0.32
    radii = {k: 0.62 for k in sp}; radii['scrCock'] = 0.66; radii['scrPB1'] = radii['scrPB2'] = 0.48
    sp['scrRatchet'] = POS['barrel']; tops['scrRatchet'] = WIND_Z[1] + 0.42; radii['scrRatchet'] = 1.2
    sp['scrCrown'] = POS['crownW']; tops['scrCrown'] = WIND_Z[1] + 0.36; radii['scrCrown'] = 0.95
    sp['scrClick'] = click_pivot; tops['scrClick'] = WIND_Z[1] + 0.32; radii['scrClick'] = 0.6
    for k, p in sp.items():
        s = slot(k, MOV, *p)
        screw(k + '_screw', s, 0, 0, tops[k], radii[k])

# ---------------------------------------------------------------- dial side: keyless and motion works
def build_keyless():
    s = slot('keyless', MOV)
    # winding stem along +y, square drive section for the pinions
    stem = lathe('stem', [(0, 8.0), (0.3, 8.0), (0.42, 8.4), (0.42, 12.0), (0.36, 12.1), (0.36, 15.9), (0.42, 16.0), (0.42, 27.0), (0.32, 27.2), (0.32, 30.5), (0, 30.5)], 'steel', s, seg=24, axis='y')
    stem.data.transform(Matrix.Translation((0, 0, -0.7)))
    # winding pinion: crown teeth on the face and pinion teeth
    g, *_ = gear_outline(16, 0.14, add=1, ded=1.4, seg=4)
    wp = solid('winding_pinion', g.difference(circle(0.42)), 1.2, -0.6, 'steel', s, bevel=0.03)
    wp.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X')); wp.data.transform(Matrix.Translation((0, 15.4, -0.7)))
    g, *_ = gear_outline(12, 0.15, add=1, ded=1.4, seg=4)
    cp = solid('sliding_pinion', g.difference(circle(0.42)), 1.6, -0.8, 'steel', s, bevel=0.03)
    cp.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X')); cp.data.transform(Matrix.Translation((0, 13.0, -0.7)))
    lever = unary_union([capsule((-3.2, 9.2), (-0.6, 13.4), 1.3), capsule((-3.2, 9.2), (-6.4, 6.6), 1.0), circle(1.1, -3.2, 9.2)]).difference(circle(0.35, -3.2, 9.2))
    solid('setting_lever', lever, 0.25, KEY_Z - 0.3, 'steel_satin', s, bevel=0.05)
    yoke = unary_union([capsule((1.8, 12.9), (5.2, 9.6), 1.1), capsule((5.2, 9.6), (6.4, 4.4), 0.8), circle(0.95, 5.2, 9.6)]).difference(circle(0.32, 5.2, 9.6))
    solid('yoke', yoke, 0.22, KEY_Z - 0.55, 'steel_satin', s, bevel=0.05)
    jumper = unary_union([capsule((-6.4, 6.6), (-9.8, 3.2), 0.7), capsule((-9.8, 3.2), (-11.6, 6.8), 0.55), circle(0.8, -11.6, 6.8)])
    solid('setting_lever_jumper', jumper, 0.18, KEY_Z - 0.3, 'steel_satin', s, bevel=0.04)
    yspring = LineString([(6.4, 4.4)] + [(6.4 + 1.2 * math.sin(t / 10 * math.pi), 4.4 - t * 0.35) for t in range(11)]).buffer(0.12)
    solid('yoke_spring', yspring, 0.15, KEY_Z - 0.5, 'steel', s)
    for i, (x, y, N, rp) in enumerate([(3.3, 8.2, 18, 1.3), (4.9, 5.9, 16, 1.15)]):
        g, *_ = gear_outline(N, 2 * rp / N, seg=4)
        solid(f'setting_wheel_{i}', g.difference(circle(0.25)), 0.22, KEY_Z - 0.6, 'steel', s, loc=(x, y, 0), bevel=0.025)
    for i, p in enumerate([(-3.2, 9.2), (5.2, 9.6), (-11.6, 6.8)]):
        screw(f'keyless_screw_{i}', s, *p, KEY_Z - 0.75, 0.45, shank=0.6, mat='blued', side=-1)

MOTION = dict(cannon=10, minute=30, minutePinion=8, hour=32)
def build_motion():
    s = slot('cannon', MOV)
    r = rotor('cannon', s)
    pinion('cannon_pinion', r, MOTION['cannon'], 0.266, KEY_Z - 0.6, 0.3)
    lathe('cannon_tube', [(0.2, -3.15), (0.5, -3.15), (0.5, KEY_Z), (0.2, KEY_Z)], 'steel', r, seg=32, closed=True)
    d = (MOTION['cannon'] + MOTION['minute']) * 0.266 / 2
    mw = slot('minuteWheel', MOV, *pol(d, math.radians(30)))
    mr = rotor('minuteWheel', mw)
    g, *_ = gear_outline(MOTION['minute'], 0.266, seg=4)
    solid('minute_wheel', g.difference(crossings(0.6, 2.9, 4, 0.4)).difference(circle(0.25)), 0.2, KEY_Z - 0.55, 'gilt', mr, bevel=0.025, uv=('planar', 0, 0, 9))
    pinion('minute_pinion', mr, MOTION['minutePinion'], 0.266, KEY_Z - 0.95, 0.32)
    hw = slot('hourWheel', MOV)
    hr = rotor('hourWheel', hw)
    g, rp, ra, rr = gear_outline(MOTION['hour'], 0.266, seg=4)
    solid('hour_wheel', g.difference(crossings(1.05, rr - 0.45, 4, 0.5)).difference(circle(0.52)), 0.2, KEY_Z - 0.95, 'gilt', hr, bevel=0.025, uv=('planar', 0, 0, 10))
    lathe('hour_tube', [(0.52, -2.98), (0.85, -2.98), (0.85, KEY_Z - 0.75), (0.52, KEY_Z - 0.75)], 'gilt', hr, seg=40, closed=True)
    # dial washer (wavy spring washer)
    bm = bmesh.new()
    seg = 96; ro, ri = 2.2, 1.0
    vs = []
    for j in range(seg):
        a = TAU * j / seg; z = KEY_Z - 1.05 - 0.06 * math.sin(3 * a)
        vs.append((bm.verts.new((ro * math.cos(a), ro * math.sin(a), z)), bm.verts.new((ri * math.cos(a), ri * math.sin(a), z))))
    for j in range(seg):
        a, b = vs[j], vs[(j + 1) % seg]
        bm.faces.new([a[0], b[0], b[1], a[1]])
    bm_to_object(bm, 'dial_washer', 'steel', hw)

# ---------------------------------------------------------------- dial and hands (FRONT frame)
DIAL = dict(r=19.4, z0=2.32, z1=2.68, sub=(0, -10.01))
def build_dial():
    s = slot('dial', FRONT)
    sub = DIAL['sub']
    g = circle(DIAL['r'], seg=256).difference(circle(0.95)).difference(circle(4.75, *sub))
    dial = prism('dial', g, DIAL['z0'], DIAL['z1'], 'enamel', s, uv=('planar', 0, 0, 2 * DIAL['r']))   # crack-free triangulation
    weighted_bevel(dial, circle(DIAL['r'], seg=256), 0.12, letter_ratio=0.5)
    finish(dial, 'enamel', uv=('planar', 0, 0, 2 * DIAL['r']))
    # sunk seconds: a recessed disc inside the opening
    prism('dial_subseconds', circle(4.78, *sub).difference(circle(0.45, *sub)), DIAL['z0'], DIAL['z0'] + 0.22, 'enamel', s, uv=('planar', 0, 0, 2 * DIAL['r']))
    # copper dial plate underneath and two dial feet
    solid('dial_plate', circle(DIAL['r'] - 0.3, seg=200).difference(circle(0.95)).difference(circle(4.6, *sub)), 0.2, DIAL['z0'] - 0.2, 'brass', s)
    for i, a in enumerate((math.radians(110), math.radians(-70))):
        lathe(f'dial_foot_{i}', [(0, DIAL['z0'] - 2.6), (0.3, DIAL['z0'] - 2.6), (0.3, DIAL['z0'] - 0.2), (0, DIAL['z0'] - 0.2)], 'brass', s, seg=16, loc=(*pol(17.2, a), 0))

def breguet(length, moon_at, moon_r, width, tail=0.0):
    shaft = Polygon([(-width / 2, -tail), (width / 2, -tail), (width * 0.26, moon_at - moon_r * 0.75), (-width * 0.26, moon_at - moon_r * 0.75)])
    tipp = Polygon([(-width * 0.3, moon_at + moon_r * 0.75), (width * 0.3, moon_at + moon_r * 0.75), (0.015, length), (-0.015, length)])
    moon = circle(moon_r, 0, moon_at).difference(circle(moon_r * 0.6, 0, moon_at + moon_r * 0.14))
    hub = circle(width * 1.4)
    return unary_union([shaft, tipp, moon, hub])

def build_hands():
    hs = slot('hourHand', FRONT); hr = rotor('hourHand', hs)
    solid('hour_hand', breguet(10.2, 7.6, 1.25, 0.85).difference(circle(0.42)), 0.24, 2.84, 'blued', hr, bevel=0.07, bres=2)
    lathe('hour_pipe', [(0.42, 2.7), (0.62, 2.7), (0.62, 3.02), (0.42, 3.02)], 'blued', hr, seg=32, closed=True)
    ms = slot('minuteHand', FRONT); mr = rotor('minuteHand', ms)
    solid('minute_hand', breguet(16.9, 13.4, 1.05, 0.72).difference(circle(0.3)), 0.22, 3.12, 'blued', mr, bevel=0.07, bres=2)
    lathe('minute_collet', [(0, 3.32), (0.55, 3.32), (0.48, 3.5), (0.2, 3.54), (0, 3.54)], 'blued', mr, seg=32)
    ss = slot('secondHand', FRONT, *DIAL['sub']); sr = rotor('secondHand', ss)
    sec = unary_union([Polygon([(-0.11, -1.4), (0.11, -1.4), (0.035, 4.25), (-0.035, 4.25)]), circle(0.42), circle(0.26, 0, -1.4)])
    solid('second_hand', sec, 0.09, 2.85, 'blued', sr, bevel=0.02)
    lathe('second_collet', [(0, 2.92), (0.3, 2.92), (0.24, 3.05), (0, 3.08)], 'blued', sr, seg=24)

# ---------------------------------------------------------------- case (CASE frame)
def build_case():
    band = slot('band', CASE)
    # middle: rounded band with a fine reeded centre line
    lathe('case_band', [(20.45, -4.75), (21.95, -4.75), (22.65, -4.45), (23.15, -3.8), (23.42, -2.6), (23.5, -1.2), (23.5, 1.2), (23.42, 2.5), (23.15, 3.7), (22.65, 4.4), (21.95, 4.65), (20.45, 4.65)], 'gold_case', band, seg=200, closed=True, uv=('cyl', -4.75, 4.65))
    lathe('case_band_inner', [(20.3, -4.6), (20.45, -4.6), (20.45, 4.5), (20.3, 4.5)], 'gold_satin', band, seg=200, closed=True)
    # movement casing ring: a brass spacer that centres the movement in the case
    cring = slot('casingRing', CASE)
    lathe('casing_ring', [(18.35, -1.6), (20.4, -1.6), (20.4, 1.9), (19.1, 1.9), (19.1, 0.4), (18.35, 0.4)], 'brass', cring, seg=180, closed=True)
    # bezel, snap-on, holding a domed crystal
    bez = slot('bezel', CASE)
    lathe('bezel', [(19.3, 4.65), (22.35, 4.65), (22.8, 5.0), (22.8, 5.32), (22.45, 6.1), (21.75, 6.65), (20.95, 6.98), (20.0, 7.08), (19.55, 6.85), (19.3, 6.0)], 'gold_case', bez, seg=200, closed=True, uv=('cyl', 4.65, 7.1))
    RC, cap = 62.0, 19.75
    dome = lambda rr: 6.7 + math.sqrt(RC * RC - rr * rr) - math.sqrt(RC * RC - cap * cap)
    outer = [(cap * i / 14, dome(cap * i / 14)) for i in range(15)]
    inner = [(rr, z - 0.75) for rr, z in reversed(outer[:-1])]
    lathe('crystal', outer + [(cap, 6.55), (cap - 0.2, 6.55)] + inner, 'glass', bez, seg=96, closed=True, smooth_angle=60)
    # pendant, crown and bow at twelve o'clock (y axis)
    pend = slot('pendant', CASE)
    lathe('pendant', [(0, 22.6), (3.25, 22.6), (3.25, 23.0), (2.9, 23.4), (2.9, 23.85), (2.25, 24.6), (2.08, 25.6), (2.5, 25.9), (2.5, 26.55), (2.12, 26.75), (2.12, 27.25), (0, 27.25)], 'gold_case', pend, seg=72, axis='y')
    # bow: a torus arc whose ends pivot in the pendant
    bm = bmesh.new()
    Rb, rb, gap, segs, tub = 8.4, 0.95, 0.3, 120, 18
    rings = []
    for i in range(segs + 1):
        t = -math.pi / 2 + gap + (TAU - 2 * gap) * i / segs
        cx, cy = math.cos(t) * Rb, 32.6 + math.sin(t) * Rb
        ringv = []
        for j in range(tub):
            p = TAU * j / tub
            rr = Rb + rb * math.cos(p)
            ringv.append(bm.verts.new((math.cos(t) * rr, 32.6 + math.sin(t) * rr, rb * math.sin(p))))
        rings.append(ringv)
    for i in range(segs):
        for j in range(tub):
            k = (j + 1) % tub
            bm.faces.new([rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]])
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    bm_to_object(bm, 'bow', 'gold_case', pend, smooth_angle=60)
    for sx in (-1, 1):
        k = lathe(f'bow_pivot_{sx}', [(0, -0.7), (1.15, -0.7), (1.25, -0.55), (1.25, 0.55), (1.15, 0.7), (0, 0.7)], 'gold_case', pend, seg=32)
        k.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y'))
        k.data.transform(Matrix.Translation((sx * math.sin(gap) * Rb, 32.6 - math.cos(gap) * Rb, 0)))
    crown = slot('crown', CASE)
    flutes = []
    for i in range(30):
        a = i / 30 * TAU; p = TAU / 30
        flutes += [pol(3.0, a), pol(3.45, a + p * 0.18), pol(3.45, a + p * 0.62), pol(3.0, a + p * 0.82)]
    cr = solid('crown_flutes', Polygon(flutes).buffer(0), 3.0, 0, 'gold_case', crown, bevel=0.12, bres=2)
    cr.data.transform(Matrix.Rotation(-math.pi / 2, 4, 'X')); cr.data.transform(Matrix.Translation((0, 27.35, 0)))
    lathe('crown_cap', [(0, 30.3), (3.1, 30.3), (3.05, 30.55), (2.7, 31.0), (1.8, 31.4), (0, 31.52)], 'gold_case', crown, seg=64, axis='y')
    lathe('crown_neck', [(0, 26.9), (1.9, 26.9), (1.9, 27.4), (0, 27.4)], 'gold_case', crown, seg=48, axis='y')
    # hinged caseback (hinge at six o'clock), with engine-turned centre
    hinge = slot('hinge', CASE, 0, -22.9, -4.75)
    back = empty('caseback_frame', hinge, (0, 22.9, 4.75))
    lathe('caseback', [(0.0, -8.02), (6, -7.94), (12, -7.62), (16.6, -7.08), (17.0, -6.95), (19.5, -6.3), (21.6, -5.62), (22.65, -5.0), (22.65, -4.74), (21.55, -4.74), (20.2, -5.5), (15.5, -6.5), (8.5, -7.22), (0.0, -7.42)], 'gold_guilloche', back, seg=200, closed=True, uv=('planar', 0, 0, 46))
    for xk in (-2.6, 0.0, 2.6):
        k = lathe(f'hinge_knuckle_{xk}', [(0, -1.2), (0.78, -1.2), (0.82, -1.1), (0.82, 1.1), (0.78, 1.2), (0, 1.2)], 'gold_case', hinge, seg=32)
        k.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Y')); k.data.transform(Matrix.Translation((xk, 0, 0)))
    # inner dust cover (cuvette), engraved
    cuv = slot('cuvette', CASE, 0, -22.4, -4.6)
    cf = empty('cuvette_frame', cuv, (0, 22.4, 4.6))
    TEXT.update(res=4, simplify=0.012)       # the dust cover is only seen at a distance
    letters = Polygon()
    if F_CINZEL:
        letters = unary_union([
            arc_geom('SEVENTEEN JEWELS . ADJUSTED . SWISS', 0.9, F_CINZEL, 15.0, math.radians(90), outward=True),
            arc_geom('18 K . 0.750 . No 6497', 0.8, F_CINZEL, 15.0, math.radians(-90)),
            text_geom('TIME TICKS DOWN', 1.3, F_CINZEL, 0.0, (0, 1.2)),
            text_geom('1897', 0.9, F_CINZEL, 0.0, (0, -1.0)),
        ])
    disc = circle(20.3, seg=160)
    parts = engraved_solid('cuvette', disc, letters, 0.0, 0.45, 0.07, 'gold_satin', cf, bevel=0.06, uv=('planar', 0, 0, 41), fill_mat='lacquer')
    for ob in parts:                       # engraving on the inside face, which faces the movement and shows when the cover is swung open
        ob.data.transform(Matrix.Translation((0, 0, -5.05)))

# ---------------------------------------------------------------- build all
build_plate()
build_barrel()
build_train()
re = 2.55
build_pallet_u = build_pallet(re)
build_balance(build_pallet_u)
build_bridges()
pivot = build_winding()
build_screws(pivot)
build_keyless()
build_motion()
build_dial()
build_hands()
build_case()

# remove leftover helper curves/meshes without users
for me in list(bpy.data.meshes):
    if me.users == 0: bpy.data.meshes.remove(me)

tris = 0
for ob in SC.objects:
    if ob.type == 'MESH':
        ob.data.calc_loop_triangles()
        tris += len(ob.data.loop_triangles)
top = sorted(((len(o.data.loop_triangles), o.name) for o in SC.objects if o.type == 'MESH'), reverse=True)[:40]
print('TOPTRIS', top)
print(f'BUILD objects={STATS["objects"]} meshes={sum(1 for o in SC.objects if o.type=="MESH")} tris={tris}')

# ---------------------------------------------------------------- baked ambient occlusion
# Each part's own occlusion (screw slots, crossings, recesses, letter cuts) is baked into a vertex colour
# with Cycles, so the page gets contact darkening for free instead of a screen-space AO pass.
def bake_ao():
    import time
    t0 = time.time()
    SC.render.engine = 'CYCLES'
    SC.cycles.device = 'CPU'
    SC.cycles.samples = 24
    SC.render.bake.target = 'VERTEX_COLORS'
    SC.render.bake.margin = 0
    aom = bpy.data.materials.new('ao_bake')
    aom.use_nodes = True
    nt = aom.node_tree; nt.nodes.clear()
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion'); ao.only_local = True; ao.samples = 16
    ao.inputs['Distance'].default_value = 0.6
    em = nt.nodes.new('ShaderNodeEmission'); out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(ao.outputs['AO'], em.inputs['Color']); nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    meshes = [o for o in SC.objects if o.type == 'MESH']
    for o in meshes: o.select_set(False)
    for o in meshes:
        me = o.data
        if not me.polygons: continue
        if 'AO' not in me.color_attributes:
            me.color_attributes.new('AO', 'BYTE_COLOR', 'POINT')
        me.color_attributes.active_color = me.color_attributes['AO']
        dims = o.dimensions
        if max(dims.x, dims.y, dims.z) > 7.5:            # big flat parts have long triangles: AO would show facets
            for c in me.color_attributes['AO'].data: c.color = (1, 1, 1, 1)
            continue
        saved = list(me.materials)
        for i in range(len(me.materials)): me.materials[i] = aom
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        try:
            bpy.ops.object.bake(type='EMIT')
        except Exception as e:
            print('BAKEFAIL', o.name, e)
        o.select_set(False)
        for i, m in enumerate(saved): me.materials[i] = m
    print(f'AOBAKE {len(meshes)} meshes in {time.time() - t0:.1f}s')

if '--no-ao' not in sys.argv:
    bake_ao()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format='GLB', export_yup=False, export_apply=True,
    export_texcoords=True, export_normals=True, export_tangents=True, export_materials='EXPORT',
    export_vertex_color='ACTIVE', export_all_vertex_colors=False,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=16, export_draco_normal_quantization=12, export_draco_texcoord_quantization=14,
)
print('EXPORTED', OUT, os.path.getsize(OUT))
