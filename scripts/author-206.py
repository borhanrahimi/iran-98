"""Author the parked Shiraz hatchback in metres. Coordinates below are game X, Y up, Z forward."""
from math import sin, cos, pi, sqrt
from pathlib import Path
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


paint = finish("Pearl", "eae9ed", .29, .16)
trim = finish("Graphite", "28272b")
black = finish("Rubber", "14151b", .84)
silver = finish("Alloy", "c6cbd0", .29, .58)
red = finish("Tail", "d32222", .23)
lens = finish("Lens", "ecf5ff", .18, .22)
glass = finish("Smoke", "28415f", .14, .32, .67)
cloth = finish("Upholstery", "414755", .93)
parts = []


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


def strip(rows, mat, flip=False, smooth=True):
    n = len(rows[0])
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


# Fender stations follow the wheel openings. The sill returns underneath the body.
axles = (-1.24,1.2)
def width(z):
    return .829-.13*max(0,(abs(z)-1.37)/.5)**2


def shoulder(z):
    return .927-.044*z-.164*max(0,(z-.82)/1.03)**2


stations = [-1.86,-1.8,-1.7,-.74,-.38,0,.42,.74,1.66,1.78,1.85]
for axle in axles:
    stations += [axle+.344*cos(i*pi/14) for i in range(15)]
    stations += [axle-.35,axle+.35]
stations.sort()
for s in (-1,1):
    side = []
    for z in stations:
        d = min(abs(z-a) for a in axles)
        y = .3+sqrt(max(0,.344**2-d*d)) if d < .345 else .188
        h,w = shoulder(z),width(z)
        side.append([(s*(w-.16),y,z),(s*(w-.025),y,z),(s*w,y+.024,z),
                     (s*(w+.002),y+(h-y)*.54,z),(s*(w-.019),h-.048,z),(s*(w-.058),h,z)])
    strip(side,paint,s<0)
    for axle in axles:
        # Wheel well, rounded sidewall, inset rim and eight alloy spokes
        def disc(inner,outer,r,m,b=0):
            rod((s*inner,.302,axle),(s*outer,.302,axle),r,m,24 if r>.1 else 12,b)
        disc(.47,.64,.34,black)
        disc(.634,.816,.302,black,.032)
        disc(.802,.823,.203,silver,.009)
        disc(.819,.826,.172,trim)
        disc(.822,.84,.067,silver,.006)
        disc(.838,.845,.032,trim)
        for k in range(8):
            a = k*pi/4
            box((s*.83,.302+.12*cos(a),axle+.12*sin(a)),(.018,.123,.036),silver,.007,a)
    box((s*.83,.51,-.02),(.023,.069,1.69),trim,.011)
    for z in (-.82,-.13,.78):
        line([(s*.812,.21,z),(s*.833,.53,z),(s*.811,shoulder(z)-.05,z),(s*.772,shoulder(z),z)],.004,trim)
    for z in (-.71,.01):
        box((s*.824,.813,z),(.031,.045,.146),trim,.014)
    rod((s*.73,.957,.652),(s*.88,1.012,.61),.026,trim)
    box((s*.896,1.045,.617),(.181,.117,.122),trim,.048)
    box((s*.896,1.045,.555),(.144,.083,.012),silver,.005)

box((0,.355,0),(1.31,.32,3.54),black,.08)
# Curved hood and rounded front fascia
strip([[(u*(width(z)-.058),shoulder(z)+.054*(1-u*u),z) for u in [k/6 for k in range(-6,7)]]
       for z in stations if z >= .74],paint,True)
strip([[(u*w,y+h*(1-u*u),z) for u in [k/6 for k in range(-6,7)]]
       for w,y,h,z in [(.67,.49,0,1.875),(.67,.62,.032,1.875),
                       (width(1.85)-.058,shoulder(1.85),.054,1.85)]],paint)
box((0,.428,1.75),(1.425,.424,.262),paint,.075)
box((0,.466,1.862),(1.407,.106,.114),trim,.048)
box((0,.332,1.88),(.93,.152,.052),black,.025)
for y in (.29,.326,.362):
    box((0,y,1.909),(.88,.01,.009),trim,.004)
box((0,.625,1.862),(.68,.072,.061),black,.027)
for s in (-1,1):
    # Tapered wraparound headlight housing
    lower = [(.31,.591,1.903),(.43,.566,1.908),(.639,.586,1.904),(.755,.63,1.825),(.803,.72,1.627)]
    upper = [(.327,.634,1.902),(.45,.678,1.903),(.629,.707,1.862),(.736,.738,1.762),(.803,.735,1.627)]
    for band in [lower,upper]:
        line([(s*x,y,z) for x,y,z in band],.006,trim)
        strip([[(s*x,y,z) for x,y,z in band],
               [(s*(x-.063),y-.042,z-.09) for x,y,z in band]],paint,(s<0) != (band is lower))
    strip([[(s*x,y,z) for x,y,z in row] for row in [lower,upper]],lens,s<0)
    rod((s*.536,.638,1.895),(s*.536,.638,1.91),.059,silver,16)
    rod((s*.536,.638,1.91),(s*.536,.638,1.915),.043,lens,16)
    rod((s*.57,.329,1.86),(s*.57,.329,1.9),.05,trim,16)
    rod((s*.57,.329,1.9),(s*.57,.329,1.907),.039,lens,16)
    line([(s*.29,.665,1.878),(s*.47,.716,1.791),(s*.627,.875,1.08)],.006,silver)

# Hatch, bumper and tail lamps
box((0,.598,-1.748),(1.443,.79,.261),paint,.098)
box((0,.345,-1.769),(1.514,.304,.277),paint,.082)
box((0,.511,-1.846),(1.512,.103,.151),trim,.047)
box((0,.348,-1.908),(.565,.147,.025),trim,.012)
for s in (-1,1):
    line([(s*.426,.566,-1.882),(s*.445,.674,-1.882),(s*.537,.833,-1.882),
          (s*.568,.907,-1.879),(s*.581,.944,-1.866),(s*.589,.975,-1.84)],.003,trim)
    line([(s*.719,.511,-1.876),(s*.758,.511,-1.78),(s*.807,.511,-1.646)],.046,trim)
    strip([[(s*x,y,z) for x,y,z in row] for row in [
        [(.452,.652,-1.893),(.48,.73,-1.9),(.522,.799,-1.892),(.573,.838,-1.875)],
        [(.562,.645,-1.903),(.586,.71,-1.913),(.621,.81,-1.9),(.668,.842,-1.871)],
        [(.689,.658,-1.881),(.708,.729,-1.9),(.718,.794,-1.879),(.72,.831,-1.823)],
        [(.753,.682,-1.769),(.772,.727,-1.763),(.776,.781,-1.754),(.754,.811,-1.725)],
        [(.799,.735,-1.63),(.801,.748,-1.625),(.797,.768,-1.621),(.785,.781,-1.615)]
    ]],red,s<0)
    line([(s*.474,.688,-1.906),(s*.581,.687,-1.915),(s*.687,.692,-1.9)],.004,red)
box((0,.78,-1.885),(.071,.083,.02),silver,.01)
box((0,.782,-1.896),(.05,.061,.009),trim,.004)
rod((.455,.191,-1.815),(.455,.191,-1.927),.038,trim,16)

# Framed glazing with a convex screen and a rising belt line
def cabin(s,u,t):
    z = -1.815 + 2.696*u + t*(.368-.992*u)
    y = .997-.107*u + t*(.384+.065*u+.052*sin(u*pi))
    return (s*(.75-.157*t+.019*sin(pi*t)),y,z)


for s in (-1,1):
    for a,b,m in [(0,.091,paint),(.091,.246,glass),(.246,.269,trim),(.269,.57,glass),
                  (.57,.607,trim),(.607,.954,glass),(.954,1,paint)]:
        us = [a,(a+b)*.5,b]
        for lo,hi,material in [(0,.07,paint),(.07,.099,trim),(.099,.924,m),(.924,.96,trim),(.96,1,paint)]:
            strip([[cabin(s,u,t) for t in [lo,(lo+hi)/2,hi]] for u in us],material,s<0)
    line([cabin(s,u,1) for u in [0,.25,.5,.75,1]],.022,paint)
    line([cabin(s,u,0) for u in [.02,.25,.5,.75,1]],.021,paint)

for u,sign in [(0,-1),(1,1)]:
    def screen(v,t):
        w,y,z = cabin(1,u,t)
        return (v*w,y+.029*(1-v*v),z+sign*.062*(1-v*v))
    for lo,hi,m in [(0,.04,paint),(.04,.091,trim),(.091,.896,glass),(.896,.938,trim),(.938,1,paint)]:
        strip([[screen(i/10,t) for i in range(-10,11)] for t in [lo,(lo+hi)/2,hi]],m,sign<0)
    for s in (-1,1):
        line([screen(s*.985,t) for t in [.02,.5,1]],.023,paint)
    if u == 0:
        line([(.044,1.051,-1.858),(-.15,1.08,-1.83),(-.39,1.086,-1.812)],.013,black)
        box((0,1.388,-1.517),(.357,.03,.044),red,.014)
    else:
        for s in (-1,1):
            line([(s*.41,.95,.923),(s*.07,.99,.891)],.011,black)
strip([[(v*.598,y+.029*(1-v*v),z+.062*(1-v*v)*(2*u-1))
        for v in [i/8 for i in range(-8,9)]]
       for u in [i/12 for i in range(13)] for _,y,z in [cabin(1,u,1)]],paint,True)
rod((0,1.433,-1.28),(0,1.674,-1.442),.006,black)
# Cabin furniture
box((0,.61,0),(1.49,.31,2.98),trim,.09)
box((0,.815,.65),(1.491,.16,.585),trim,.055)
box((0,.93,-1.468),(1.37,.076,.735),trim,.033)
box((0,.865,-1.014),(1.29,.416,.19),cloth,.08,-.16)
for s in (-1,1):
    box((s*.372,.828,-.137),(.514,.513,.157),cloth,.068,-.16)
    box((s*.372,.652,.089),(.528,.125,.54),cloth,.05)
    for z in (-.184,-1.075):
        box((s*.372,1.157,z),(.285,.177,.136),cloth,.05)
        for x in (-.074,.074):
            rod((s*.372+x,1.036,z),(s*.372+x,1.114,z),.01,silver)
line([(.37+.155*cos(i*pi/10),.93+.143*sin(i*pi/10),.323+.047*sin(i*pi/10))
      for i in range(21)],.016,black)
rod((.37,.93,.32),(.37,.84,.54),.047,trim)
box((0,1.285,.271),(.236,.077,.045),trim,.019)

# Bake bevels and batch by surface to keep the runtime draw count bounded.
bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = parts[0]
bpy.ops.object.convert(target='MESH')
bpy.ops.object.join()
car = bpy.context.object
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
car.name = "Shiraz206"
car.data.name = "Five door hatchback"
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/vehicles/shiraz-206.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root / "public/models/vehicles/shiraz-206.glb"),
                          export_format="GLB",export_animations=False)
