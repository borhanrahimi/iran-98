"""Run in Blender 4.5 from the repository root. Dimensions are in metres, +Z forward in game."""
from math import sin, cos, pi, copysign
from pathlib import Path
import bpy
from mathutils import Vector, Color

root = Path(__file__).resolve().parents[1]
models = root / "public/models/characters"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.import_scene.gltf(filepath=str(models / "shiraz-player-lowpoly.glb"), bone_heuristic="BLENDER")
body = bpy.data.objects["Shiraz_player"]
material = body.data.materials[0]
vertices, faces, colors, weights = [], [], [], []


def mix(lower, upper, start, end):
    def skin(y):
        t = min(1, max(0, (y - start) / (end - start)))
        return {lower: 1-t, upper: t}
    return skin


def rings(rows, paint, bone, smooth=False):
    n, base = len(rows[0]), len(vertices)
    col = Color([v / 255 for v in bytes.fromhex(paint)]).from_srgb_to_scene_linear()
    for row in rows:
        for x, y, z in row:
            if bone == "Head":
                x *= 1.13
                y = 1.50 + (y-1.50)*1.12
                z *= 1.09
            vertices.append((x, -z, y))
            colors.append((*col, 1))
            weights.append({bone: 1} if isinstance(bone, str) else bone(y))
    faces.append((tuple(range(base, base+n)), False))
    for j in range(len(rows)-1):
        for i in range(n):
            a = base + n*j + i
            b = base + n*j + (i+1) % n
            faces.append(((a, a+n, b+n, b), smooth))
    faces.append((tuple(reversed(range(len(vertices)-n, len(vertices)))), False))


def loft(profile, paint, bone, n=12, power=1, fold=None, smooth=False):
    def bend(t):
        return copysign(abs(t)**power, t)
    rows = []
    for y, w, d, x, z in profile:
        row = []
        for i in range(n):
            a = 2*pi*i/n
            p = Vector((x+w*bend(cos(a)), y, z+d*bend(sin(a))))
            if fold:
                fold(p, a, y)
            row.append(p)
        rows.append(row)
    rings(rows, paint, bone, smooth)


def tube(path, paint, bone, n=7, smooth=False):
    # Parallel transport keeps the section aligned through curved fingers and locks.
    rows = []
    axis = None
    for i, (*pos, radius) in enumerate(path):
        tangent = (Vector(path[min(i+1,len(path)-1)][:3])-Vector(path[max(0,i-1)][:3])).normalized()
        if axis is None:
            axis = tangent.orthogonal()
        axis = (axis - tangent*axis.dot(tangent)).normalized()
        other = axis.cross(tangent)
        rows.append([Vector(pos)+radius*(axis*cos(2*pi*k/n)+other*sin(2*pi*k/n)) for k in range(n)])
    rings(rows, paint, bone, smooth)


def oval(x, y, z, w, h, d, paint, bone):
    loft([(y+h*sin(a), w*cos(a), d*cos(a), x, z) for a in (-1.39,-.78,0,.78,1.39)],
         paint, bone, 8, smooth=True)


skin, hair, tee, denim = "dc955f", "221b1a", "262326", "50678b"
chest, head = "Chest", "Head"


def drape(p, a, y):
    loose = max(0, (1.36-y)/.51)
    p.z += loose*(.024*cos(3*a+4*y)+.009*sin(4*a))
    if p.z < -.08:
        p.z -= .024 * max(0, 1-abs(y-1.03-1.22*p.x)/.085)
    p.y += loose*(.013*sin(3*a+1)+.012*sin(a))


loft([(.842,.22,.182,0,0),(.866,.223,.182,0,0),(.973,.208,.158,0,0),
      (1.13,.2,.14,0,0),(1.27,.21,.14,0,0),(1.375,.211,.123,0,0),
      (1.43,.16,.10,0,-.005),(1.47,.083,.078,0,0)],tee,chest,16,.84,drape)
loft([(.84,.222,.184,0,0),(.86,.224,.185,0,0)],"1c1b1e",chest,16,.84,drape)
loft([(1.455,.104,.087,0,0),(1.48,.083,.076,0,0)],"18171a",chest,16)
loft([(1.44,.067,.066,0,0),(1.58,.058,.062,0,.006)],skin,mix(chest,head,1.49,1.56))
loft([(.783,.151,.107,0,0),(.84,.186,.132,0,0),(.953,.174,.126,0,0)],denim,chest)

# Jaw, cheekbones, brow and temples
loft([(1.503,.043,.046,0,.055),(1.524,.074,.082,0,.033),(1.57,.096,.108,0,.014),
      (1.617,.11,.121,0,.006),(1.662,.112,.124,0,.002),(1.73,.102,.114,0,-.006),
      (1.774,.063,.079,0,-.008)],skin,head,16,.88)
tube([(0,1.651,.12,.008),(0,1.598,.142,.014),(0,1.589,.128,.014)],"ce8557",head)
tube([(-.026,1.556,.12,.001),(0,1.553,.125,.003),(.026,1.556,.12,.001)],"904e3d",head)
for s in (-1,1):
    oval(s*.11,1.603,-.002,.016,.033,.023,skin,head)
    oval(s*.122,1.603,.002,.006,.017,.012,"bc704d",head)
    oval(s*.044,1.626,.119,.021,.009,.006,"fff3e3",head)
    oval(s*.043,1.626,.124,.008,.009,.004,"35201a",head)
    tube([(s*.022,1.651,.126,.004),(s*.05,1.657,.118,.007),(s*.074,1.65,.103,.002)],hair,head)
    tube([(s*.023,1.629,.125,.001),(s*.045,1.635,.125,.0025),(s*.066,1.628,.115,.001)],hair,head)

# Cropped sides under long swept locks
loft([(1.551,.074,.037,0,-.074),(1.59,.097,.067,0,-.058),(1.647,.118,.099,0,-.041),
      (1.69,.132,.137,0,-.006),(1.744,.126,.133,0,-.009),(1.792,.076,.086,.01,-.01)],hair,head,14)
for i in range(12):
    a = 2*pi*i/12
    x,z = cos(a),sin(a)
    tube([(.085*x,1.649,-.01+.085*z,.038),(.112*x,1.704,-.012+.113*z,.047),
          (.084*x+.021,1.763+.018*x,.092*z,.051),(.057*x+.058,1.801+.022*z,.054*z-.025,.018)],
         ["261e1c","201a19","2c221f"][i%3],head,6)
for i in range(5):
    x = -.085+i*.039
    tube([(x,1.703,.089,.032),(x+.013,1.755,.103,.04),
          (x+.04,1.793-.025*abs(i-2),.062,.032),(x+.066,1.805-.026*abs(i-2),.007,.005)],hair,head)

for s, side in [(-1,"R"),(1,"L")]:
    upper, hand = "Arm"+side, "Forearm"+side
    loft([(1.088,.089,.104,s*.234,0),(1.108,.091,.105,s*.232,0),
          (1.268,.085,.099,s*.211,0),(1.382,.076,.088,s*.187,0),
          (1.433,.039,.056,s*.153,0)],tee,mix(upper,chest,1.38,1.44),12,.88)
    loft([(1.086,.09,.105,s*.234,0),(1.103,.092,.106,s*.233,0)],"1c1b1e",upper)
    loft([(.855,.033,.038,s*.232,.003),(.944,.045,.05,s*.235,0),
          (1.024,.055,.055,s*.236,0),(1.085,.048,.051,s*.235,0),
          (1.16,.056,.055,s*.23,0)],skin,mix(hand,upper,1.038,1.118),10)
    loft([(.764,.025,.045,s*.232,.01),(.809,.034,.052,s*.234,.009),
          (.866,.033,.04,s*.232,.004)],skin,hand,10,.8)
    for i, length in enumerate([.057,.07,.076,.067]):
        z = -.024+i*.023
        tube([(s*.233,.785,z,.013),(s*.235,.752,z,.012),
              (s*.218,.787-length,z+.003,.011),(s*.202,.788-length,z+.005,.008)],skin,hand,6,True)
    tube([(s*.222,.826,.036,.019),(s*.209,.8,.063,.016),(s*.209,.77,.072,.01)],skin,hand)

    thigh, shin, foot = "Thigh"+side, "Shin"+side, "Foot"+side
    knee, hip = mix(shin,thigh,.405,.537), mix(thigh,chest,.705,.89)
    def leg(y):
        return hip(y) if y > .6 else knee(y)
    x = s*.106

    def creases(p, a, y):
        if y < .28 or .39 < y < .53:
            p.y += .018*sin(a+s*16*y)
            p.z += .008*cos(2*a+21*y)
        p.z += .009*sin(3*a+y*9)

    loft([(.101,.087,.1,x,0),(.136,.1,.122,x,.002),(.178,.091,.112,x,-.004),
          (.236,.099,.119,x,-.01),(.344,.096,.111,x,-.005),(.42,.098,.114,x,-.002),
          (.46,.091,.103,x,0),(.51,.101,.119,x,0),(.625,.098,.122,x,0),
          (.75,.099,.127,x,0),(.846,.093,.122,s*.099,0),(.938,.072,.103,s*.088,0)],
         denim,leg,12,.84,creases)
    loft([(.098,.088,.101,x,0),(.119,.096,.114,x,.001)],"425777",shin,12,.84,creases)
    # Patch pockets with a stitched V and outseam
    loft([(.654,.009,.006,x,-.123),(.682,.06,.009,x,-.118),
          (.791,.062,.009,x,-.119)],"465f82",leg,10,.58)
    tube([(x-.055,.766,-.127,.0025),(x,.742,-.13,.0025),(x+.055,.766,-.127,.0025)],"8291a5",leg,5)
    tube([(x+s*w,y,0,.003) for y,w in [(.135,.1),(.18,.091),(.24,.099),(.42,.098),
          (.46,.091),(.51,.101),(.75,.099)]],"3d5373",leg,5)

    loft([(.001,.067,.151,x,.042),(.014,.071,.155,x,.042)],"998678",foot,12,.68)
    loft([(.014,.071,.155,x,.042),(.041,.07,.154,x,.042)],"f1e8d9",foot,12,.68)
    loft([(.04,.068,.15,x,.042),(.068,.065,.141,x,.036),
          (.105,.057,.103,x,.007),(.141,.052,.073,x,-.021)],"fcf7ee",foot,12,.76)
    loft([(.04,.061,.036,x,-.075),(.104,.052,.031,x,-.073)],"ded4c8",foot,10,.75)
    loft([(.078,.029,.01,x,-.1),(.112,.026,.009,x,-.098)],"f5efe3",foot,8)
    for j in range(4):
        y,z = .083+j*.01,.146-j*.019
        tube([(x-.038,y-.01,z,.004),(x,y,z,.005),(x+.038,y-.01,z,.004)],"fffdf8",foot,5)

mesh = bpy.data.meshes.new("Shiraz streetwear")
mesh.from_pydata(vertices, [], [f for f,_ in faces])
mesh.update()
mesh.materials.append(material)
body.data = mesh
for bone in body.parent.data.bones:
    body.vertex_groups.new(name=bone.name)
attribute = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
for i, color in enumerate(colors):
    attribute.data[i].color = color
for i in range(len(weights)):
    for name, weight in weights[i].items():
        if weight:
            body.vertex_groups[name].add([i], weight, 'REPLACE')
for poly, (_, smooth) in zip(mesh.polygons, faces):
    poly.use_smooth = smooth
assert not mesh.validate()
assert body.find_armature() and len(body.vertex_groups) == 12
bpy.ops.object.select_all(action='DESELECT')
body.select_set(True)
body.parent.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.wm.save_as_mainfile(filepath=str(root / "art/characters/shiraz-streetwear.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(models / "shiraz-streetwear.glb"), use_selection=True,
                          export_format="GLB", export_animations=False, export_yup=True)
