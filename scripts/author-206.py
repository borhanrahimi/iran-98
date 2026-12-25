"""Author the parked Shiraz hatchback in metres. Coordinates below are game X, Y up, Z forward."""
from math import ceil, copysign, cos, pi, sin, sqrt
from pathlib import Path
import bmesh
import bpy
from mathutils import Color, Matrix, Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0


def finish(name, rgb, rough=.55, metal=0, opacity=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    c = Color([n/255 for n in bytes.fromhex(rgb)]).from_srgb_to_scene_linear()
    bsdf.inputs["Base Color"].default_value = (*c, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Alpha"].default_value = opacity
    m.diffuse_color = (*c, opacity)
    return m


# Matte, softly shaded surfaces in the colours of the reference illustration
paint = finish("Pearl", "d3ccd3", .68)
trim = finish("Graphite", "343136", .8)
black = finish("Rubber", "1c1b20", .9)
silver = finish("Alloy", "a8a2a6", .6)
seam = finish("Seam", "8d868d", .9)
red = finish("Tail", "d8322b", .45)
glow = finish("TailLight", "ec5a4c", .45)
lens = finish("Lens", "e6edf2", .3)
glass = finish("Smoke", "42536d", .6, 0, .8)
cloth = finish("Upholstery", "5a6478", .95)
parts = []
group = "Shiraz206"


def xyz(p):
    x,y,z = p
    return Vector((x,-z,y))


def part(obj, mat, bevel=0):
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft edges", "BEVEL")
        mod.width = bevel
        mod.segments = 2 if bevel >= .02 else 1
        mod.harden_normals = True
    obj["group"] = group
    parts.append(obj)


def box(pos, size, mat, radius=.01, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=xyz(pos))
    o = bpy.context.object
    x,y,z = size
    o.data.transform(Matrix.Diagonal((x,z,y,1)))
    o.rotation_euler.x = tilt
    part(o, mat, radius)


def rod(p, q, radius, mat, sides=10, bevel=0):
    a,b = xyz(p),xyz(q)
    bpy.ops.mesh.primitive_cylinder_add(vertices=sides, radius=radius, depth=(b-a).length, location=(a+b)/2)
    obj = bpy.context.object
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices)==4
    part(obj, mat, bevel)


def strip(rows, mat, flip=False, smooth=True, outward=False):
    n = len(rows[0])
    if outward:
        # Face away from the middle of the car, whichever side the panel is on
        k = len(rows)//2
        a,b,c = (Vector(p) for p in (rows[k-1][n//2-1],rows[k-1][n//2],rows[k][n//2-1]))
        z = max(-.8,min(.8,a.z))
        flip = (b-a).cross(c-a).dot(a-Vector((0,a.y,z))) < 0
    faces = []
    for j in range(len(rows)-1):
        for i in range(n-1):
            k = j*n+i
            f = (k,k+1,k+1+n,k+n)
            faces.append(f[::-1] if flip else f)
    data = bpy.data.meshes.new(mat.name)
    data.from_pydata([xyz(p) for row in rows for p in row], [], faces)
    for f in data.polygons:
        f.use_smooth = smooth
    obj = bpy.data.objects.new(mat.name,data)
    bpy.context.collection.objects.link(obj)
    part(obj,mat)


def line(points, r, mat):
    for a,b in zip(points,points[1:]):
        rod(a,b,r,mat,6)


# One rounded shell. Plan outlines run from the middle of the tail, round the left side, to the nose.
axles = (-1.13,1.09)
WHEEL, ARCH, BOTTOM = .302, .35, .225


def lerp(a,b,t):
    return a+(b-a)*t


def table(rows,x):
    for (x0,*a),(x1,*b) in zip(rows,rows[1:]):
        if x <= x1:
            t = max(0,(x-x0)/(x1-x0))
            t = t*t*(3-2*t)
            return [lerp(p,q,t) for p,q in zip(a,b)]
    return rows[-1][1:]


def belt(z):
    """Height of the shoulder: level beside the cabin, falling along the bonnet."""
    return lerp(.965,.905,(z+1.7)/2.5) if z < .8 else .905-.185*((z-.8)/.95)**1.7


def outline(w,rear,front,rc=(.2,.2),fc=(.3,.36),bow=(.055,.1)):
    pts = [(x*(w-rc[0])/8,-rear+bow[0]*(x/8)**2) for x in range(8)]
    zr,zf = -rear+bow[0],front-bow[1]
    pts += [(w-rc[0]+rc[0]*sin(a),zr+rc[1]*(1-cos(a))) for a in [i*pi/16 for i in range(8)]]
    pts += [(w,lerp(zr+rc[1],zf-fc[1],i/32)) for i in range(32)]
    pts += [(w-fc[0]*(1-cos(a)),zf-fc[1]*(1-sin(a))) for a in [i*pi/20 for i in range(10)]]
    pts += [((w-fc[0])*(1-i/8),front-bow[1]*(1-i/8)**2) for i in range(9)]
    return pts


#        height  half width  tail   nose
SHELL = [(.225,  .765,       1.725, 1.72),
         (.29,   .8,         1.775, 1.77),
         (.42,   .812,       1.79,  1.785),
         (.58,   .815,       1.775, 1.765),
         (.78,   .803,       1.735, 1.73),
         (.90,   .785,       1.705, 1.7),
         (.95,   .765,       1.69,  1.68)]


def ring(v):
    w,rear,front = table(SHELL,lerp(BOTTOM,.95,v))
    return [(x,lerp(BOTTOM,belt(z),v),z) for x,z in outline(w,rear,front)]


def on(q,y,off=0,nose=False):
    """Point on the shell `q` metres round from the middle of the tail (or nose) at height y."""
    v = (y-BOTTOM)/(.93-BOTTOM)
    for _ in range(5):
        row = ring(min(1,max(0,v)))
        if nose:
            row = row[::-1]
        d = abs(q)
        for (x0,_,z0),(x1,_,z1) in zip(row,row[1:]):
            step = sqrt((x1-x0)**2+(z1-z0)**2)
            if d <= step:
                break
            d -= step
        t = d/step
        x,z = lerp(x0,x1,t),lerp(z0,z1,t)
        v = (y-BOTTOM)/(belt(z)-BOTTOM)
    nx,nz = (z0-z1)/step,(x1-x0)/step
    if nose:
        nx,nz = -nx,-nz
    # Outward is away from the car's long axis
    if nx*x+nz*(z-(0 if abs(z) < .8 else copysign(.8,z))) < 0:
        nx,nz = -nx,-nz
    return ((x+nx*off)*(1 if q >= 0 else -1),y,z+nz*off)


def at_z(z,nose=False,y=.5):
    """Distance round the outline at which the side reaches z at height y."""
    low,high = .75,3.2
    for _ in range(30):
        mid = (low+high)/2
        if (on(mid,y,0,nose)[2] < z) != nose:
            low = mid
        else:
            high = mid
    return low


def patch(columns,mat,off,nose=False,rows=5,side=1):
    """Panel laid on the shell. Each column is (distance round, low, high)."""
    fine = []
    for a,b in zip(columns,columns[1:]):
        n = max(1,ceil((b[0]-a[0])/.05))
        fine += [tuple(lerp(p,q,i/n) for p,q in zip(a,b)) for i in range(n)]
    fine.append(columns[-1])
    strip([[on(side*q if q else 1e-6*side,lerp(lo,hi,j/(rows-1)),off,nose) for j in range(rows)] for q,lo,hi in fine],mat,outward=True)


def band(q0,q1,low,high,mat,off,nose=False,side=1,taper=(0,1)):
    """Rubber strip with rounded edges that follows the shell."""
    n = max(2,ceil((q1-q0)/.05))
    rows = []
    for i in range(n+1):
        t = i/n
        thick = off*min(1,(t*n+.15)/1.2 if taper[0] else 1,((1-t)*n+.15)/1.2 if taper[1] else 1)
        q = lerp(q0,q1,t) or 1e-6
        rows.append([on(side*q,lerp(low,high,k),thick*g,nose) for k,g in
                     [(0,-.2),(.02,.75),(.16,1),(.84,1),(.98,.75),(1,-.2)]])
    strip(rows,mat,smooth=False,outward=True)


def solid(rings,mats,pick):
    """Closed shell from outlines of the left side, mirrored and capped."""
    n = len(rings[0])
    verts = [xyz(p) for row in rings for p in row+[(-x,y,z) for x,y,z in row[-2:0:-1]]]
    m = 2*n-2
    faces,kinds = [],[]
    for j in range(len(rings)-1):
        for i in range(m):
            faces.append((j*m+i,j*m+(i+1)%m,(j+1)*m+(i+1)%m,(j+1)*m+i))
            kinds.append(pick(j,min(i,m-1-i)))
    return verts,faces,kinds,m,n


def cap(verts,faces,kinds,m,n,j,crown,kind):
    """Closes ring j with a gently crowned surface."""
    base = j*m
    lines = []
    for i in range(n):
        l,r = base+i,base+(m-i)%m
        row = [l]
        if l != r:
            a,b = verts[l],verts[r]
            for k in range(1,8):
                u = 1-k/4
                p = a.lerp(b,k/8)
                p.z += crown(-a.y)*(1-u*u)
                verts.append(p)
                row.append(len(verts)-1)
            row.append(r)
        lines.append(row)
    for a,b in zip(lines,lines[1:]):
        z = -(verts[a[0]].y+verts[b[0]].y)/2
        if len(a) == 1 or len(b) == 1:
            one,many = (a,b) if len(a) == 1 else (b,a)
            for p,q in zip(many,many[1:]):
                faces.append((one[0],p,q)); kinds.append(kind(z,0))
        else:
            for k in range(8):
                faces.append((a[k],a[k+1],b[k+1],b[k])); kinds.append(kind(z,abs(k-3.5)))


def shell(name,verts,faces,kinds,mats):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    for m in mats:
        data.materials.append(m)
    for f,k in zip(data.polygons,kinds):
        f.material_index = k
    obj = bpy.data.objects.new(name,data)
    bpy.context.collection.objects.link(obj)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bm.to_mesh(data)
    bm.free()
    obj["group"] = group
    parts.append(obj)
    return obj


def crease(obj,angle):
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.shade_smooth_by_angle(angle=angle)


levels = [0,.06,.12,.2,.3,.4,.5,.6,.7,.8,.88,.94,.975,1]
made = solid([ring(v) for v in levels],None,lambda j,i: 0)
cap(*made,0,lambda z: 0,lambda z,k: 1)
cap(*made,len(levels)-1,lambda z: .012 if z < .55 else .012+.05*min(1,(z-.55)/.4),lambda z,k: 1 if -1.6 < z < .7 and k < 3.4 else 0)
lower = shell("Lower body",*made[:3],[paint,trim,black])
for s in (-1,1):
    for axle in axles:
        bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=ARCH,depth=.5,location=xyz((s*.8,WHEEL,axle)),rotation=(0,pi/2,0))
        cutter = bpy.context.object
        cutter.data.materials.append(black)
        cut = lower.modifiers.new("Arch","BOOLEAN")
        cut.object,cut.operation,cut.solver,cut.material_mode = cutter,'DIFFERENCE','EXACT','TRANSFER'
        bpy.context.view_layer.objects.active = lower
        bpy.ops.object.modifier_apply(modifier=cut.name)
        bpy.data.objects.remove(cutter)
crease(lower,.6)

# Glasshouse: the same kind of outline, leaning in from the shoulder to the roof
SIDE = 32


def roof(z):
    return 1.4+.035*(1-((z+.55)/.85)**2)


def house(t):
    lean = t+.05*sin(pi*t)
    low = outline(.765,1.685,.93,(.17,.17),(.2,.2),(.05,.12))
    high = outline(.575,1.3,.1,(.13,.13),(.14,.14),(.045,.09))
    rows = []
    for (x0,z0),(x1,z1) in zip(low,high):
        z = lerp(z0,z1,t)
        rows.append((lerp(x0,x1,t)+x0*.045*sin(pi*t),lerp(belt(z0)-.012,roof(z1),lean-.05*sin(pi*t)*.4),z))
    return rows


def house_on(i,t,off):
    row,up = house(t),house(min(1,t+.02))
    k = min(int(i),len(row)-2)
    f = i-k
    p,q,r = (Vector(v) for v in (row[k],row[k+1],up[k]))
    n = (q-p).cross(r-p).normalized()
    point = p.lerp(q,f)
    if n.dot(point-Vector((0,point.y,-.4))) < 0:
        n = -n
    return point+n*off


# Columns: 0-8 tail, 8-16 rear corner, 16-48 side, 48-58 front corner, 58-66 screen
def window(i):
    if i < 11 or i >= 53:
        return glass
    if i < 13 or i >= 51:
        return paint
    u = i-16
    if u < 5:
        return paint
    if u == 5 or u in (17,18) or u >= 34:
        return trim
    return glass


heights = [0,.012,.045,.18,.35,.5,.65,.78,.875,.915,.96,1]
mats = [paint,trim,glass]


def pick(j,i):
    m = window(i)
    if m is paint or j in (0,len(heights)-2,len(heights)-3) and j != len(heights)-3:
        return 0
    if j in (1,len(heights)-3) or i in (10,53):
        return 1
    return mats.index(m)


made = solid([house(t) for t in heights],mats,pick)
cap(*made,len(heights)-1,lambda z: .035,lambda z,k: 0)
crease(shell("Glasshouse",*made[:3],mats),.7)

arch_rear,arch_front = at_z(axles[0]-ARCH-.005),at_z(axles[1]+ARCH+.005,True)
door_back,door_front = at_z(axles[0]+ARCH+.03),at_z(axles[1]-ARCH-.03)
for s in (-1,1):
    # Bumper strips wrap to the wheel arches; the side strip continues their line
    band(-.01,arch_rear,.43,.55,trim,.034,side=s)
    # A soft lip catches the light under the plate
    band(-.01,arch_rear,.232,.262,paint,.016,side=s)
    band(-.01,arch_front,.42,.51,trim,.03,True,side=s)
    band(door_back,door_front,.455,.525,trim,.02,side=s,taper=(1,1))
    # Tail lamp: pointed inner foot, upright outer edge, short return along the wing
    lamp = [(.43,.645,.66),(.5,.635,.785),(.55,.635,.862),(.72,.645,.872),(.86,.665,.868),(.98,.7,.855)]
    patch([(q-(.008 if i == 0 else 0)+(.008 if i == 5 else 0),lo-.007,hi+.007) for i,(q,lo,hi) in enumerate(lamp)],seam,.01,side=s)
    patch(lamp,red,.016,side=s)
    patch([(.555,.76,.852),(.72,.752,.862),(.85,.748,.858)],glow,.021,side=s)
    # Hatch shut line from the lamp to the bumper
    patch([(.448,.555,.64),(.455,.555,.64)],seam,.006,side=s)
    patch([(0,.556,.562),(.45,.556,.562)],seam,.006,rows=2,side=s)
    for z in (axles[0]+ARCH+.02,-.06,.7):
        # Straight up the door, whatever the body does beside it
        low,high = .25 if z > -.5 else .5,belt(z)-.012
        rows = [lerp(low,high,j/13) for j in range(14)]
        strip([[on(s*(at_z(z,y=y)+w),y,.008) for y in rows] for w in (0,.007)],seam,outward=True)
    for z in (-.6,.1):
        q = at_z(z)
        band(q-.075,q+.075,.79,.835,trim,.026,side=s,taper=(1,1))
    # Front: swept headlamp, fog lamp, half of the grille and intake
    head = [(.33,.6,.632),(.45,.578,.662),(.62,.58,.69),(.78,.6,.706),(.95,.63,.722),(1.1,.68,.735)]
    patch([(q,lo-.007,hi+.006) for q,lo,hi in head],trim,.004,True,side=s)
    patch(head,lens,.01,True,side=s)
    patch([(.47,.595,.65),(.57,.592,.668)],silver,.013,True,side=s)
    patch([(0,.6,.64),(.27,.6,.632)],black,.006,True,side=s)
    patch([(0,.265,.385),(.46,.265,.385),(.5,.29,.36)],black,.006,True,side=s)
    patch([(.58,.285,.355),(.66,.285,.355)],lens,.008,True,side=s)
    # Door mirror, the same dark plastic all round
    rod((s*.73,.965,.56),(s*.86,1.01,.53),.026,trim)
    box((s*.885,1.045,.52),(.2,.135,.11),trim,.045)

# Plate recess and the shadowed floor
for s in (-1,1):
    patch([(0,.258,.41),(.316,.258,.41)],seam,.006,side=s)
box((0,.31,0),(1.2,.14,2.9),black,.05)


def hatch(x,t,off):
    """Point on the tail glass at a sideways position."""
    row = house(t)
    i = next(k for k in range(16) if row[k+1][0] >= abs(x) or k == 15)
    p = house_on(i+(abs(x)-row[i][0])/(row[i+1][0]-row[i][0]),t,off)
    return (p.x*(1 if x >= 0 else -1),p.y,p.z)


# Rear wiper from its hub, high brake lamp and aerial
line([hatch(.09,.09,.02),hatch(-.05,.15,.026),hatch(-.2,.175,.024),hatch(-.4,.185,.018)],.014,black)
rod(hatch(.09,.09,0),hatch(.09,.09,.035),.026,black,12)
strip([[hatch(x,t,.02) for t in (.915,.955)] for x in (-.13,-.065,0,.065,.13)],red)
rod((.07,1.45,-1.06),(.07,1.485,-1.075),.02,black,8)
rod((.07,1.48,-1.07),(.095,1.72,-1.17),.007,black)

for s in (-1,1):
    for axle in axles:
        group = "Wheel"+("F" if axle > 0 else "R")+("L" if s > 0 else "R")

        def disc(inner,outer,r,m,b=0):
            rod((s*inner,WHEEL,axle),(s*outer,WHEEL,axle),r,m,28 if r > .1 else 12,b)
        disc(.6,.8,WHEEL,black,.03)
        disc(.79,.806,.205,silver,.008)
        disc(.8,.812,.055,seam,.006)
        for k in range(8):
            a = (k+.5)*pi/4
            box((s*.806,WHEEL+.135*cos(a),axle+.135*sin(a)),(.006,.06,.032),trim,0,a)
        group = "Shiraz206"

# Cabin shapes seen through the glass
box((0,.96,.52),(1.24,.09,.3),trim,.03)
box((0,1.0,-.98),(1.18,.2,.13),cloth,.05,-.16)
for s in (-1,1):
    box((s*.34,1.03,-.2),(.46,.26,.13),cloth,.05,-.16)
    for z in (-.23,-1.03):
        box((s*.34,1.2,z),(.25,.15,.1),cloth,.045)
line([(.34+.15*cos(i*pi/8),1.0+.13*sin(i*pi/8),.27+.05*sin(i*pi/8)) for i in range(17)],.014,black)
box((0,1.3,.17),(.2,.06,.03),trim,.015)

# Bake bevels and batch by surface to keep the runtime draw count bounded.
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
nodes = {}
for name in ["Shiraz206","WheelFL","WheelFR","WheelRL","WheelRR"]:
    members = [o for o in bpy.context.scene.objects if o.get("group") == name]
    bpy.ops.object.select_all(action='DESELECT')
    for o in members:
        o.select_set(True)
    bpy.context.view_layer.objects.active = members[0]
    bpy.ops.object.join()
    nodes[name] = bpy.context.object
    nodes[name].name = nodes[name].data.name = name
car = nodes.pop("Shiraz206")
car.data.name = "Five door hatchback"
# Each wheel turns about its own hub: X spins it, Y steers it.
for name,wheel in nodes.items():
    hub = xyz(((1 if name[-1] == "L" else -1)*.725,.302,axles[1] if name[-2] == "F" else axles[0]))
    wheel.data.transform(Matrix.Translation(-hub))
    wheel.location = hub
    wheel.parent = car
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/vehicles/shiraz-206.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root / "public/models/vehicles/shiraz-206.glb"),
                          export_format="GLB",export_animations=False)
