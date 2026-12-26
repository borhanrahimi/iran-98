"""Authors the player and the townspeople on one shared 12-bone skeleton.

Run in Blender 4.5 from the repository root. Dimensions are in metres, +Z forward in game."""
from math import sin, cos, pi, copysign
from pathlib import Path
from random import Random
from sys import argv
import bpy
from mathutils import Vector, Color
from mathutils.bvhtree import BVHTree

root = Path(__file__).resolve().parents[1]
models = root / "public/models/characters"
vertices, faces, colors, weights = [], [], [], []
chance = Random(71)


def mix(lower, upper, start, end):
    def skin(y, x=0):
        t = min(1, max(0, (y - start) / (end - start)))
        return {lower: 1-t, upper: t}
    return skin


def rings(rows, paint, bone, smooth=False, tone=0):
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
            weights.append({bone: 1} if isinstance(bone, str) else bone(y, x))
    faces.append((tuple(range(base, base+n)), False))
    for j in range(len(rows)-1):
        for i in range(n):
            a = base + n*j + i
            b = base + n*j + (i+1) % n
            if tone:
                # Broad cloth facets: split along alternating diagonals, each with its own shade
                split = [(a,a+n,b+n),(a,b+n,b)] if (i+j) % 2 else [(a,a+n,b),(b,a+n,b+n)]
                for tri in split:
                    k = 1 + tone*(chance.random()*2-1)
                    start = len(vertices)
                    for v in tri:
                        vertices.append(vertices[v])
                        colors.append((*[c*k for c in colors[v][:3]], 1))
                        weights.append(weights[v])
                    faces.append(((start,start+1,start+2), False))
                continue
            faces.append(((a, a+n, b+n, b), smooth))
    faces.append((tuple(reversed(range(base+n*(len(rows)-1), base+n*len(rows)))), False))


def loft(profile, paint, bone, n=12, power=1, fold=None, smooth=False, tone=0):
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
    rings(rows, paint, bone, smooth, tone)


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


chest, head = "Chest", "Head"


def drape(p, a, y):
    loose = max(0, (1.36-y)/.51)
    # Pulled across the waist and out from under the arms
    pull = .055*2.718**(-((y-1.07)/.09)**2)*sin(2*a+y*48)+.03*2.718**(-((y-1.3)/.06)**2)*sin(3*a-y*40)
    p.x *= 1+pull
    p.z *= 1+pull
    p.z += loose*.02*cos(3*a+4*y)
    if .9 < y < 1.4:
        p.x += (chance.random()-.5)*.02
        p.y += (chance.random()-.5)*.05
    if p.z < -.08:
        p.z -= .024 * max(0, 1-abs(y-1.03-1.22*p.x)/.085)
    p.y += loose*(.013*sin(3*a+1)+.012*sin(a))


def gather(centre, height, depth, waves=2, s=1):
    """Cloth bunched up round a joint: ridges that run slanted round the limb and fade out above and below."""
    def fold(p, a, y):
        near = 2.718**(-((y-centre)/height)**2)
        k = 1+depth*near*sin(waves*a*s+(y-centre)*62)
        p.x = fold.x+(p.x-fold.x)*k
        p.z *= k
    fold.x = 0
    return fold


def shade(paint, k):
    return "".join(f"{min(255,max(0,round(int(paint[i:i+2],16)*k))):02x}" for i in (0,2,4))


def joint_sleeve(upper, hand, body):
    low, high = mix(hand,upper,1.0,1.09), mix(upper,body,1.38,1.44)
    return lambda y, x=0: high(y) if y > 1.2 else low(y)


def skirt(y, x=0):
    """Hem of a long coat: each half follows its own leg, blending across the middle."""
    leg = min(1,max(0,(.93-y)/.27))
    left = min(1,max(0,.5+x/.16))
    return {chest: 1-leg, "ThighL": leg*left, "ThighR": leg*(1-left)}


def tee_shirt(tee, band, collar, tone):
    loft([(.842,.218,.18,0,0),(.866,.221,.18,0,0),(.93,.211,.166,0,0),(1.0,.203,.154,0,0),(1.05,.202,.148,0,0),(1.1,.2,.145,0,0),
          (1.19,.206,.143,0,0),(1.29,.211,.136,0,0),(1.375,.212,.123,0,0),
          (1.43,.16,.10,0,-.005),(1.47,.083,.078,0,0)],tee,chest,11,.86,drape,tone=tone)
    loft([(.84,.222,.184,0,0),(.86,.224,.185,0,0)],band,chest,11,.86,drape)
    loft([(1.455,.104,.087,0,0),(1.48,.083,.076,0,0)],collar,chest,16)


def shirt(look, tone):
    """Collared shirt with a button front, worn loose or under a waistcoat."""
    top, vest = look["top"], look.get("vest")
    if vest:
        # Flat under the waistcoat, showing only at the hem and shoulders
        loft([(.85,.212,.17,0,0),(.9,.205,.16,0,0),(1.19,.19,.13,0,0),(1.375,.205,.118,0,0),
              (1.43,.16,.10,0,-.005),(1.47,.083,.078,0,0)],top,chest,11,.86,tone=tone)
    else:
        loft([(.862,.215,.173,0,0),(.93,.207,.162,0,0),(1.0,.2,.152,0,0),(1.05,.199,.147,0,0),(1.1,.198,.144,0,0),(1.19,.204,.142,0,0),(1.29,.209,.135,0,0),(1.375,.21,.123,0,0),
              (1.43,.16,.10,0,-.005),(1.47,.083,.078,0,0)],top,chest,11,.86,drape,tone=tone)
    front = [(.9,.166),(1.0,.157),(1.19,.145),(1.36,.127),(1.43,.103)] if not vest else [(.885,.168),(1.0,.158),(1.19,.144),(1.36,.13),(1.445,.09)]
    if vest:
        loft([(.885,.224,.18,0,-.002),(1.0,.216,.166,0,-.002),(1.19,.212,.152,0,-.002),(1.36,.205,.138,0,-.004),
              (1.425,.158,.112,0,-.008),(1.45,.115,.094,0,-.008)],vest,chest,12,.86,tone=tone*.7)
        # Shirt showing through the open front
        loft([(y,w,.014,0,z+.006) for (y,z),w in zip(front[1:],(.02,.036,.066,.08))],top,chest,8,.6)
    loft([(y,.013,.006,0,z+(.018 if vest else .004)) for y,z in front],shade(top,.86),chest,6,.6)
    for i in range(4):
        y = 1.0+i*.1
        oval(0,y,(.183 if vest else .168)-.0001*((y-1)*100)**1.6*.5,.007,.007,.004,shade(top,.55),chest)
    loft([(1.445,.098,.088,0,-.004),(1.492,.078,.077,0,-.004)],shade(top,.93),chest,12)
    for s in (-1,1):
        tube([(s*.012,1.462,.092,.006),(s*.045,1.44,.104,.017),(s*.074,1.462,.07,.009)],shade(top,.98),chest,5)
    if not vest:
        # Chest pocket
        loft([(1.215,.034,.006,.095,.133),(1.29,.036,.006,.093,.124)],shade(top,.9),chest,8,.5)
    loft([(.783,.151,.107,0,0),(.84,.186,.132,0,0),(.953,.174,.126,0,0)],look["bottom"],chest)


def coat(look, tone):
    """Knee-length manteau over trousers, with a belt and a button line."""
    top = look["top"]
    hem, end = look.get("length",0), .485

    def pleats(p, a, y):
        # Soft vertical folds that open towards the hem
        k = 1+.055*min(1,max(0,(.98-y)/.4))*sin(6*a+.8)+.03*2.718**(-((y-1.1)/.06)**2)*sin(2*a+y*55)
        p.x *= k
        p.z *= k
        if y < 1:
            p.y += hem*(1-y)/.515
    loft([(.485,.24,.196,0,0),(.56,.24,.195,0,0),(.66,.237,.191,0,0),(.76,.231,.182,0,0),(.88,.21,.168,0,0),(.97,.186,.15,0,0),(1.05,.17,.137,0,0),
          (1.1,.174,.136,0,0),(1.2,.182,.137,0,.002),(1.33,.187,.122,0,0),(1.405,.158,.103,0,-.004),(1.47,.08,.076,0,0)],top,skirt,16,.94,pleats,tone=tone)
    loft([(.478,.242,.198,0,0),(.497,.242,.198,0,0)],look.get("trim",shade(top,.78)),skirt,16,.94,pleats)
    loft([(1.035,.179,.145,0,0),(1.075,.178,.144,0,0)],shade(top,.7),chest,13,.92)
    loft([(1.036,.02,.008,0,.146),(1.074,.02,.008,0,.146)],"b79a62",chest,8,.6)
    loft([(y,.009,.006,.018,z) for y,z in ((.52+hem*.93,.204),(.76+hem*.47,.187),(1.03,.146))],shade(top,.72),skirt,6,.6)
    loft([(.783,.15,.107,0,0),(.84,.17,.12,0,0),(.953,.15,.115,0,0)],look["bottom"],chest)


def features(look):
    skin, hair = look["skin"], look.get("brow",look["hair"])
    nose, ear = look.get("nose",shade(skin,.915)), look.get("ear",shade(skin,.83))
    loft([(1.44,.067,.066,0,0),(1.58,.058,.062,0,.006)],skin,mix(chest,head,1.49,1.56))
    if look["cut"] == "tee":
        loft([(.783,.151,.107,0,0),(.84,.186,.132,0,0),(.953,.174,.126,0,0)],look["bottom"],chest)

    # Jaw, cheekbones, brow and temples
    jaw, chin = look.get("jaw",1), look.get("chin",0)
    loft([(1.503-chin,.043*jaw,.046,0,.055),(1.524-chin*.6,.074*jaw,.082,0,.033),(1.57,.096*(jaw*.6+.4),.108,0,.014),
          (1.617,.11,.121,0,.006),(1.662,.112,.124,0,.002),(1.73,.102,.114,0,-.006),
          (1.774,.063,.079,0,-.008)],skin,head,16,.88)
    big = look.get("beak",1)
    tube([(0,1.651,.12,.008*big),(0,1.625,.122+.012*big,.01*big),(0,1.598,.128+.014*big,.014*big),(0,1.589,.128,.014*big)],nose,head)
    lips = look.get("lips")
    tube([(-.026,1.556,.12,.001),(0,1.553,.125,.0045 if lips else .003),(.026,1.556,.12,.001)],lips or "904e3d",head)
    for s in (-1,1):
        oval(s*.11,1.603,-.002,.016,.033,.023,skin,head)
        oval(s*.122,1.603,.002,.006,.017,.012,ear,head)
        oval(s*.044,1.626,.119,.021,.009,.006,"fff3e3",head)
        oval(s*.043,1.626,.124,.008,.009,.004,look.get("eyes","35201a"),head)
        b = look.get("brows",1)
        tube([(s*.022,1.651,.126,.004*b),(s*.05,1.657,.118,.007*b),(s*.074,1.65,.103,.002*b)],hair,head)
        tube([(s*.023,1.629,.125,.001),(s*.045,1.635,.125,.0025),(s*.066,1.628,.115,.001)],hair,head)
    if look.get("moustache"):
        for s in (-1,1):
            tube([(0,1.572,.131,.007),(s*.022,1.57,.127,.0085),(s*.043,1.56,.112,.003)],hair,head,6)
    beard = look.get("beard")
    if beard == "stubble":
        loft([(1.5,.042*jaw,.045,0,.056),(1.522,.076*jaw,.084,0,.0335),(1.553,.0925*(jaw*.6+.4),.104,0,.0185),(1.572,.0975*(jaw*.6+.4),.1085,0,.0135)],blend(skin,look["hair"],.34),head,16,.88)
        tube([(-.028,1.556,.122,.002),(0,1.553,.128,.004),(.028,1.556,.122,.002)],"904e3d",head)
    elif beard == "goatee":
        loft([(1.488,.026,.02,0,.088),(1.508,.036,.03,0,.09),(1.532,.034,.026,0,.102),(1.545,.026,.012,0,.112)],hair,head,10,.85)
    elif beard == "long":
        loft([(1.43,.02,.016,0,.098),(1.46,.05,.036,0,.085),(1.5,.074,.066,0,.058),(1.53,.086,.094,0,.03),(1.553,.096,.107,0,.016),(1.57,.1,.107,0,.013)],hair,head,16,.88,tone=.1)
        tube([(-.03,1.557,.124,.004),(0,1.555,.131,.006),(.03,1.557,.124,.004)],"904e3d",head)
    elif beard:
        loft([(1.498,.036,.04,0,.062),(1.52,.078,.086,0,.034),(1.553,.095,.106,0,.016),(1.566,.1,.107,0,.013)],hair,head,16,.88)
        tube([(-.03,1.557,.124,.004),(0,1.555,.13,.006),(.03,1.557,.124,.004)],"904e3d",head)
    if look.get("glasses"):
        for s in (-1,1):
            ring = [(s*.046+.027*cos(a*pi/5),1.626+.02*sin(a*pi/5),.134-.05*abs(.027*cos(a*pi/5)*s)) for a in range(11)]
            tube([(*p,.0028) for p in ring],"2a2628",head,5)
            tube([(s*.072,1.63,.13,.0028),(s*.113,1.632,.06,.0028),(s*.118,1.622,.0,.0028)],"2a2628",head,5)
        tube([(-.02,1.63,.137,.0028),(.02,1.63,.137,.0028)],"2a2628",head,5)


def blend(a, b, t):
    return "".join(f"{round(int(a[i:i+2],16)*(1-t)+int(b[i:i+2],16)*t):02x}" for i in (0,2,4))


def cropped(hair, tone=.14, lift=0):
    """The cut below every short style: tight at the neck and over the ears."""
    loft([(1.551,.074,.037,0,-.074),(1.59,.097,.067,0,-.058),(1.647,.117,.099,0,-.041),
          (1.69,.124,.127,0,-.008),(1.744,.117,.124,0,-.008),(1.782+lift,.078,.09,0,-.01),(1.795+lift,.03,.04,0,-.014)],hair,head,13,tone=tone)


def side_hair(hair):
    """Parted on the left and combed across, lock by lock."""
    cropped(hair)
    for i in range(7):
        z = .098-i*.03
        tube([(.066,1.752-.004*i,z*.9,.013),(.028,1.79,z,.024),(-.036,1.792-.002*i,z*1.02,.027),(-.094,1.752,z*.92,.021),(-.113,1.705,z*.8,.007)],shade(hair,.88+.09*(i%4)),head,6)
    for i in range(3):
        tube([(.078,1.75,.07-i*.05,.012),(.106,1.722,.068-i*.052,.015),(.114,1.682,.05-i*.05,.006)],shade(hair,.95+.08*i),head,5)


def curly_hair(hair):
    cropped(hair, .2)
    for i in range(46):
        # Curls spread evenly over the crown
        up = 1-i/45*.78
        a, flat = i*2.39996, (1-up*up)**.5
        y = 1.69+.118*up
        if y < 1.72 and sin(a) > .35:
            continue
        r = .02+.009*((i*7)%5)/4
        x, z = .118*flat*cos(a), -.008+.124*flat*sin(a)
        tube([(x*.86,y-.012,z*.86,r),(x*1.04+.008,y+.004,z*1.04,r*1.08),(x*1.08,y+.017,z*1.08-.006,r*.5)],shade(hair,.82+.13*(i%4)),head,6)


def slick_hair(hair):
    """Combed straight back."""
    cropped(hair)
    for i in range(9):
        x = -.092+i*.023
        rise = 1.787-abs(i-4)*.0075
        tube([(x*.94,1.722,.106-abs(i-4)*.004,.011),(x,rise-.013,.07,.019),(x*1.02,rise,.0,.021),(x*.98,1.762,-.078,.019),(x*.86,1.69,-.126,.011)],shade(hair,.88+.08*(i%4)),head,6)


def receding_hair(hair):
    bald(hair)
    for i in range(6):
        x = -.07+i*.028
        tube([(x*.8,1.768,.05,.004),(x,1.788,.0,.009),(x*1.04,1.768,-.07,.012),(x*1.06,1.7,-.118,.009)],shade(hair,.92+.08*(i%3)),head,5)


def long_hair(hair):
    """Tied back, with a tail between the shoulders."""
    slick_hair(hair)
    tube([(0,1.725,-.135,.02),(0,1.7,-.168,.03),(.004,1.63,-.186,.033),(-.004,1.55,-.176,.026),(.004,1.48,-.17,.008)],shade(hair,.95),head,7)
    loft([(1.706,.028,.024,0,-.158),(1.722,.027,.023,0,-.152)],"2a2628",head,8)


def beanie(paint):
    loft([(1.672,.124,.128,0,-.012),(1.7,.13,.138,0,-.006),(1.726,.129,.137,0,-.006),(1.732,.123,.131,0,-.008),(1.778,.108,.116,0,-.014),(1.81,.07,.078,0,-.02),(1.826,.02,.024,0,-.024)],paint,head,16,tone=.1)
    loft([(1.67,.128,.133,0,-.012),(1.716,.135,.143,0,-.006)],shade(paint,.8),head,16,tone=.06)


def ball_cap(paint, peak):
    loft([(1.688,.125,.131,0,-.006),(1.72,.129,.137,0,-.004),(1.764,.114,.123,0,-.006),(1.794,.072,.08,0,-.008),(1.803,.012,.014,0,-.008)],paint,head,14)
    loft([(1.69,.084,.066,0,.146),(1.7,.086,.07,0,.142),(1.708,.074,.05,0,.128)],peak,head,12)
    oval(0,1.744,.124,.024,.017,.008,peak,head)
    oval(0,1.804,-.008,.009,.006,.009,peak,head)


def swept_hair(hair, tones):
    # Cropped sides under long swept locks
    loft([(1.551,.074,.037,0,-.074),(1.59,.097,.067,0,-.058),(1.647,.118,.099,0,-.041),
          (1.69,.132,.137,0,-.006),(1.744,.126,.133,0,-.009),(1.792,.076,.086,.01,-.01)],hair,head,14)
    for i in range(12):
        a = 2*pi*i/12
        x,z = cos(a),sin(a)
        tube([(.085*x,1.649,-.01+.085*z,.038),(.112*x,1.704,-.012+.113*z,.047),
              (.084*x+.021,1.763+.018*x,.092*z,.051),(.057*x+.058,1.801+.022*z,.054*z-.025,.018)],
             tones[i%3],head,6)
    for i in range(5):
        x = -.085+i*.039
        tube([(x,1.703,.089,.032),(x+.013,1.755,.103,.04),
              (x+.04,1.793-.025*abs(i-2),.062,.032),(x+.066,1.805-.026*abs(i-2),.007,.005)],hair,head)


def bald(hair):
    loft([(1.551,.074,.037,0,-.074),(1.59,.1,.07,0,-.056),(1.647,.119,.1,0,-.036),(1.668,.117,.1,0,-.034)],hair,head,12,tone=.12)


def short_hair(hair, capped):
    loft([(1.551,.074,.037,0,-.074),(1.59,.097,.067,0,-.058),(1.647,.117,.099,0,-.041),
          (1.69,.126,.128,0,-.008),(1.744,.119,.126,0,-.008),(1.785,.078,.09,0,-.01),(1.798,.03,.04,0,-.014)],hair,head,11,tone=.14)
    for i in range(0 if capped else 5):
        x = -.076+i*.038
        tube([(x,1.713,.1,.017),(x+.012,1.744,.098,.024),(x+.022,1.774,.058,.024)],shade(hair,.9+.1*(i%3)),head,6)


def flat_cap(paint):
    loft([(1.695,.128,.134,0,-.004),(1.712,.137,.146,0,.002),(1.748,.132,.142,0,.004),(1.779,.088,.1,0,.006),(1.79,.03,.036,0,.006)],paint,head,12,tone=.1)
    loft([(1.692,.094,.05,0,.118),(1.704,.092,.05,0,.112),(1.714,.08,.036,0,.1)],shade(paint,.82),head,10)


def scarf(paint, hair):
    """Headscarf: a hood set back from the face, wrapped under the chin and over the shoulders."""
    tube([(-.088,1.68,.088,.016),(-.05,1.712,.112,.02),(.012,1.722,.117,.02),(.06,1.707,.108,.018),(.09,1.678,.086,.014)],hair,head,7)
    loft([(1.488,.1,.104,0,-.008),(1.515,.112,.112,0,-.018),(1.57,.13,.121,0,-.032),(1.65,.138,.13,0,-.034),
          (1.715,.133,.139,0,-.02),(1.764,.103,.122,0,-.014),(1.798,.052,.066,0,-.018),(1.804,.01,.012,0,-.02)],paint,head,13,.95,tone=.13)
    wrap = mix(chest,head,1.44,1.54)
    loft([(1.355,.17,.126,0,0),(1.385,.176,.132,0,0),(1.435,.15,.122,0,.002),(1.482,.108,.106,0,.004),(1.53,.108,.112,0,.004),(1.546,.1,.1,0,0)],paint,wrap,12,.95,tone=.13)
    tube([(.02,1.47,.108,.024),(.055,1.41,.136,.03),(.07,1.32,.15,.028),(.076,1.245,.15,.012)],shade(paint,.93),chest,6)


def shawl(paint, hair, fringe):
    """A long scarf worn loose: set far back over parted hair, one end thrown over the shoulder."""
    for s in (-1,1):
        for i in range(3):
            tube([(s*.012,1.79-i*.004,.05-i*.026,.016),(s*.058,1.766,.094-i*.03,.022),(s*.1,1.705,.076-i*.03,.02),(s*.112,1.64,.034-i*.02,.012)],shade(hair,.9+.12*i),head,6)
    loft([(1.488,.104,.1,0,-.02),(1.53,.122,.112,0,-.034),(1.6,.136,.112,0,-.052),(1.68,.141,.116,0,-.05),
          (1.74,.129,.115,0,-.046),(1.784,.096,.096,0,-.046),(1.812,.046,.05,0,-.05),(1.816,.01,.012,0,-.05)],paint,head,15,.95,tone=.12)
    wrap = mix(chest,head,1.44,1.54)
    loft([(1.34,.178,.132,0,0),(1.38,.184,.138,0,0),(1.43,.158,.13,0,.002),(1.475,.118,.114,0,.002),(1.52,.112,.114,0,0),(1.54,.1,.1,0,0)],paint,wrap,14,.95,gather(1.43,.07,.05,3),tone=.12)
    for x,low,k in ((.085,1.0,.95),(-.07,1.12,.88)):
        loft([(low,.034,.01,x,.158),(low+.1,.036,.013,x,.156),(1.3,.038,.018,x*.95,.146),(1.4,.036,.026,x*.8,.128)],shade(paint,k),chest,9,.8,tone=.08)
        loft([(low-.014,.036,.011,x,.158),(low+.012,.036,.011,x,.158)],fringe,chest,9,.8)


def maghnaeh(paint):
    """School and office hood: one piece, close round the face and falling over the shoulders."""
    loft([(1.488,.098,.106,0,-.006),(1.52,.112,.116,0,-.014),(1.57,.127,.124,0,-.026),(1.65,.134,.131,0,-.028),
          (1.715,.13,.14,0,-.014),(1.764,.101,.122,0,-.012),(1.796,.052,.066,0,-.016),(1.802,.01,.012,0,-.018)],paint,head,15,.95,tone=.08)
    loft([(1.25,.214,.158,0,.004),(1.27,.214,.158,0,.004),(1.34,.206,.15,0,.002),(1.41,.168,.134,0,.002),(1.47,.116,.112,0,.004),(1.53,.106,.112,0,.004),(1.545,.098,.1,0,0)],paint,mix(chest,head,1.44,1.54),16,.95,gather(1.33,.08,.035,4),tone=.08)


def apron(paint):
    loft([(.6,.15,.016,0,.186),(.62,.152,.018,0,.186),(.8,.15,.022,0,.178),(.95,.15,.024,0,.166)],paint,skirt,12,.6,tone=.08)
    loft([(.93,.15,.024,0,.166),(1.05,.146,.024,0,.154),(1.12,.1,.022,0,.147),(1.33,.084,.02,0,.13)],paint,chest,12,.6,tone=.06)
    loft([(1.02,.218,.166,0,0),(1.045,.217,.165,0,0)],shade(paint,.72),chest,14,.88)
    loft([(.76,.075,.008,0,.202),(.87,.078,.008,0,.196)],shade(paint,.85),skirt,8,.5)
    for s in (-1,1):
        tube([(s*.076,1.32,.142,.008),(s*.082,1.42,.1,.008),(s*.06,1.478,.0,.008),(s*.03,1.47,-.085,.008)],shade(paint,.72),chest,5)


def stripes(paint, count, tee):
    """Bands knitted into a pullover or T-shirt."""
    for i in range(count):
        y = .95+i*.4/count
        t = min(1,max(0,(y-.93)/.4))
        loft([(y,.217-.004*(1-abs(2*t-1)),.176-.036*t,0,0),(y+.026,.216-.004*(1-abs(2*t-1)),.174-.036*t,0,0)],paint,chest,18,.86)


def muffler(paint):
    loft([(1.42,.13,.118,0,.004),(1.45,.124,.116,0,.006),(1.486,.1,.1,0,.006),(1.5,.086,.086,0,.004)],paint,chest,14,.95,gather(1.46,.05,.06,3),tone=.1)
    loft([(1.13,.034,.014,.05,.158),(1.28,.036,.018,.046,.15),(1.42,.03,.024,.03,.125)],shade(paint,.9),chest,8,.8,tone=.08)


def bake_shade(mesh):
    """Darkens creases, armpits, inner legs and the skin under collars: soft contact shadows stored in the vertex colours."""
    tree = BVHTree.FromPolygons([v.co.copy() for v in mesh.vertices],[tuple(p.vertices) for p in mesh.polygons])
    rnd, rays = Random(5), []
    for i in range(26):
        z, a = (i+.5)/26, i*2.39996
        rays.append((cos(a)*(1-z*z)**.5, sin(a)*(1-z*z)**.5, z))
    seen, out = {}, []
    for v in mesh.vertices:
        n, key = v.normal, tuple(round(c,4) for c in (*v.co,*v.normal))
        if key not in seen:
            t = n.orthogonal().normalized()
            b, start, dark = n.cross(t), v.co+n*.004, 0
            for x,y,z in rays:
                hit = tree.ray_cast(start,t*x+b*y+n*z,.16)
                if hit[0] is not None:
                    dark += (1-hit[3]/.16)**.7
            seen[key] = 1-min(.62,1.05*dark/len(rays))
        out.append(seen[key])
    return out


def chador(paint):
    """Open cloak from the crown to the ankles. Below the waist each half follows its own leg part of the way."""
    def cloak(y, x=0):
        if y > 1.44:
            up = min(1,(y-1.44)/.1)
            return {chest: 1-up, head: up}
        leg = .72*min(1,max(0,(.93-y)/.3))
        left = min(1,max(0,.5+x/.2))
        return {chest: 1-leg, "ThighL": leg*left, "ThighR": leg*(1-left)}
    loft([(.1,.285,.265,0,.01),(.3,.28,.25,0,.01),(.55,.282,.238,0,.01),(.8,.29,.228,0,.012),(1.0,.3,.232,0,.022),
          (1.16,.302,.225,0,.024),(1.3,.27,.175,0,.01),(1.39,.21,.145,0,0),(1.45,.138,.122,0,.004)],paint,cloak,15,.94,tone=.16)
    # The hood in its own coordinates: `rings` enlarges whatever hangs on the head bone only
    loft([(1.488,.104,.108,0,-.01),(1.515,.117,.117,0,-.022),(1.57,.136,.126,0,-.038),(1.65,.145,.136,0,-.04),
          (1.715,.14,.146,0,-.026),(1.768,.108,.128,0,-.02),(1.804,.056,.07,0,-.022),(1.81,.01,.012,0,-.024)],paint,head,13,.95,tone=.13)
    # Folds falling from the hand that holds it closed
    for x,low in ((-.05,.2),(.02,.14),(.085,.24)):
        tube([(x*.4,1.16,.24,.01),(x*.8,.95,.25,.018),(x,.6,.245,.02),(x*1.2,low,.262,.012)],shade(paint,1.12),cloak,5)


def hood(paint):
    loft([(1.36,.1,.04,0,-.1),(1.4,.13,.062,0,-.1),(1.455,.128,.07,0,-.088),(1.5,.096,.05,0,-.08)],paint,chest,10,.8,tone=.12)
    loft([(1.44,.112,.096,0,-.004),(1.476,.1,.088,0,0),(1.5,.084,.076,0,-.004)],shade(paint,.9),chest,12)
    for s in (-1,1):
        tube([(s*.03,1.46,.092,.004),(s*.034,1.4,.112,.004),(s*.03,1.32,.135,.005)],"efe9dc",chest,5)
    loft([(.93,.12,.02,0,.15),(.95,.13,.024,0,.15),(1.06,.1,.02,0,.142)],shade(paint,.9),chest,8,.6)


def girth(amount):
    """A bigger belly and rounder sides, or slimmer ones for negative amounts. Arms and head keep their size."""
    for i, (x,back,y) in enumerate(vertices):
        if any(name.startswith(("Arm","Forearm","Head","Shin","Foot")) for name,w in weights[i].items() if w > .5):
            continue
        swell = amount*2.718**(-((y-1.03)/.19)**2)
        vertices[i] = (x*(1+.17*swell), back*(1+(.5 if back < 0 else .16)*swell), y)


def shoulder_bag(paint):
    loft([(.82,.038,.115,.292,0),(.835,.046,.128,.292,0),(.98,.042,.118,.288,0),(1.0,.03,.1,.286,0)],paint,chest,10,.55)
    loft([(.92,.05,.12,.291,0),(.99,.045,.116,.288,0)],shade(paint,.86),chest,10,.55)
    for z in (-.1,.1):
        tube([(.286,.98,z,.008),(.24,1.2,z*1.5,.008),(.12,1.42,z*1.06,.008),(.1,1.455,z*.5,.008)],shade(paint,.75),chest,5)


def backpack(paint):
    loft([(.96,.12,.05,0,-.2),(.985,.142,.07,0,-.205),(1.2,.142,.075,0,-.2),(1.34,.125,.06,0,-.182),(1.385,.08,.035,0,-.165)],paint,chest,10,.6,tone=.12)
    loft([(1.0,.1,.03,0,-.278),(1.15,.1,.03,0,-.276),(1.165,.09,.02,0,-.272)],shade(paint,.82),chest,10,.55)
    for s in (-1,1):
        tube([(s*.1,1.38,-.15,.016),(s*.112,1.472,-.02,.018),(s*.116,1.41,.108,.018),(s*.118,1.3,.139,.017),(s*.128,1.16,.15,.016),(s*.19,1.04,.11,.014),(s*.215,1.0,-.03,.012),(s*.14,.99,-.18,.012)],shade(paint,.72),chest,6)


def limbs(look, tone):
    top, denim, skin = look.get("sleeve",look["top"]), look["bottom"], look["skin"]
    long, cuff = look.get("long"), look.get("cuff",shade(top,.74 if not look.get("long") else .88))
    hem, pocket, stitch = look.get("hem",shade(denim,.84)), look.get("pocket",shade(denim,.93)), look.get("stitch",shade(denim,1.4))
    shoe = look.get("shoes","fcf7ee")
    leather = "shoes" in look
    sole = shade(shoe,.55) if leather else "998678"
    rubber, heel, tab, lace = (shade(shoe,k) for k in (.7,.85,.95,1.2)) if leather else ("f1e8d9","ded4c8","f5efe3","fffdf8")
    for s, side in [(-1,"R"),(1,"L")]:
        upper, hand = "Arm"+side, "Forearm"+side
        elbow, wrist, shoulder = gather(1.09,.06,.075,2,s), gather(.915,.04,.06,1,-s), gather(1.36,.07,.05,2,s)
        elbow.x, wrist.x, shoulder.x = s*.235, s*.235, s*.19
        if long:
            loft([(1.03,.064,.068,s*.236,0),(1.062,.071,.076,s*.236,0),(1.094,.069,.074,s*.234,0),(1.13,.073,.08,s*.231,0),
                  (1.2,.071,.079,s*.223,0),(1.29,.075,.083,s*.209,0),(1.382,.07,.08,s*.187,0),
                  (1.433,.039,.056,s*.153,0)],top,joint_sleeve(upper,hand,chest),9,.92,lambda p,a,y: elbow(p,a,y) if y < 1.24 else shoulder(p,a,y),tone=tone)
            loft([(.868,.045,.051,s*.233,.002),(.893,.056,.062,s*.235,.001),(.922,.053,.058,s*.235,0),(.985,.058,.062,s*.236,0),
                  (1.045,.066,.07,s*.236,0),(1.08,.067,.071,s*.235,0),(1.12,.062,.066,s*.234,0)],top,mix(hand,upper,1.02,1.09),9,.92,lambda p,a,y: elbow(p,a,y) if y > .98 else wrist(p,a,y),tone=tone)
            loft([(.862,.05,.056,s*.233,.002),(.884,.053,.058,s*.234,.002)],cuff,hand,8,.92)
            loft([(.83,.032,.039,s*.233,.004),(.88,.034,.04,s*.232,.003)],skin,hand,10)
        else:
            loft([(1.088,.087,.101,s*.234,0),(1.112,.088,.101,s*.232,0),(1.18,.083,.096,s*.224,0),
                  (1.268,.083,.097,s*.211,0),(1.33,.078,.091,s*.199,0),(1.382,.075,.087,s*.187,0),
                  (1.433,.039,.056,s*.153,0)],top,mix(upper,chest,1.38,1.44),9,.92,shoulder,tone=tone)
            loft([(1.086,.09,.105,s*.234,0),(1.103,.092,.106,s*.233,0)],cuff,upper,8,.92)
            loft([(.85,.029,.037,s*.232,.003),(.882,.031,.038,s*.233,.002),(.944,.041,.047,s*.235,0),
                  (1.01,.051,.053,s*.237,.002),(1.05,.05,.05,s*.236,0),(1.085,.045,.048,s*.235,-.003),
                  (1.16,.055,.055,s*.23,0)],skin,mix(hand,upper,1.038,1.118),11)
            if look.get("watch"):
                loft([(.872,.036,.042,s*.233,.002),(.89,.037,.043,s*.233,.002)],look["watch"],hand,11)
                loft([(.868,.006,.016,s*.271,.004),(.894,.006,.016,s*.271,.004)],"e8e4da",hand,8)
        loft([(.768,.021,.046,s*.234,.009),(.785,.027,.052,s*.235,.009),(.812,.031,.053,s*.234,.009),
              (.842,.029,.045,s*.232,.007),(.868,.029,.037,s*.232,.004)],skin,hand,11,.82)
        # Four separate fingers, the little one curled most, and a thumb with its own ball
        for i, (length,curl) in enumerate([(.056,.036),(.071,.029),(.077,.024),(.069,.018)]):
            z, fan = -.031+i*.0245, (i-1.5)*.0055
            tube([(s*.234,.79,z*.92,.0125),(s*.236,.765,z,.0118),
                  (s*(.232-curl*.25),.788-length*.72,z+fan,.0102),(s*(.231-curl),.782-length,z+fan*1.4,.0088),
                  (s*(.229-curl*1.45),.779-length*1.04,z+fan*1.5,.0045)],skin,hand,6,True)
        tube([(s*.224,.838,.026,.017),(s*.216,.812,.05,.0175),(s*.209,.786,.066,.0135),(s*.205,.762,.074,.0112),(s*.203,.75,.077,.005)],skin,hand,7,True)

        thigh, shin, foot = "Thigh"+side, "Shin"+side, "Foot"+side
        knee, hip = mix(shin,thigh,.405,.537), mix(thigh,chest,.705,.89)
        def leg(y, _=0):
            return hip(y) if y > .6 else knee(y)
        x = s*.112

        fit = look.get("fit",0)

        def creases(p, a, y):
            # Narrower or wider down the leg, bunched behind the knee, stacked over the shoe and pulled in at the hip
            slim = 1+fit*min(1,max(0,(.86-y)/.4))
            k = slim*(1+.07*2.718**(-((y-.47)/.06)**2)*sin(2*a+s*y*60)+.06*2.718**(-((y-.15)/.06)**2)*sin(a*s+y*95)+.035*2.718**(-((y-.8)/.07)**2)*sin(3*a+y*50))
            p.x = x+(p.x-x)*k
            p.z *= k
            if y < .28 or .39 < y < .53:
                p.y += .012*sin(a+s*16*y)
            if .14 < y < .8:
                p.y += (chance.random()-.5)*.045
                p.x += (chance.random()-.5)*.012
                p.z += (chance.random()-.5)*.02

        # Loose straight leg that breaks over the shoe
        loft([(.09,.1,.119,x,0),(.13,.106,.127,x,.004),(.17,.099,.12,x,.002),(.22,.102,.123,x,-.002),(.32,.098,.119,x,-.01),
              (.4,.099,.117,x,-.006),(.44,.105,.122,x,.002),(.48,.1,.119,x,.004),(.53,.105,.124,x,0),(.67,.107,.129,x,0),
              (.76,.108,.132,x,0),(.81,.102,.128,x,0),(.86,.093,.122,s*.099,0),(.938,.072,.103,s*.088,0)],
             denim,leg,10,.88,creases,tone=look.get("fold",.13))
        loft([(.087,.101,.12,x,0),(.102,.102,.121,x,.001)],hem,shin,10,.88,creases)
        if look.get("jeans"):
            # Patch pockets with a stitched V and outseam
            loft([(.654,.009,.006,x,-.128),(.682,.058,.009,x,-.127),
                  (.785,.06,.009,x,-.127)],pocket,leg,10,.58)
            tube([(x-.055,.762,-.136,.0025),(x,.738,-.138,.0025),(x+.055,.762,-.136,.0025)],stitch,leg,5)

        loft([(.001,.067,.151,x,.042),(.014,.071,.155,x,.042)],sole,foot,12,.68)
        loft([(.014,.071,.155,x,.042),(.041,.07,.154,x,.042)],rubber,foot,12,.68)
        loft([(.04,.068,.15,x,.042),(.068,.065,.141,x,.036),
              (.105,.057,.103,x,.007),(.141,.052,.073,x,-.021)],shoe,foot,12,.76)
        loft([(.04,.061,.036,x,-.075),(.104,.052,.031,x,-.073)],heel,foot,10,.75)
        loft([(.078,.029,.01,x,-.1),(.112,.026,.009,x,-.098)],tab,foot,8)
        for j in range(4):
            y,z = .083+j*.01,.146-j*.019
            tube([(x-.038,y-.01,z,.004),(x,y,z,.005),(x+.038,y-.01,z,.004)],lace,foot,5)


def author(person, look):
    for data in (vertices, faces, colors, weights):
        data.clear()
    chance.seed(71)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.import_scene.gltf(filepath=str(models / "player/lowpoly.glb"), bone_heuristic="BLENDER")
    body = bpy.data.objects["Shiraz_player"]
    material = body.data.materials[0]
    tone = look.get("tone",.14)
    if look["cut"] == "tee":
        tee_shirt(look["top"], look.get("band",shade(look["top"],.74)), look.get("collar",shade(look["top"],.63)), tone)
    elif look["cut"] == "shirt":
        shirt(look, tone)
    elif look["cut"] == "chador":
        chador(look["top"])
    else:
        coat(look, tone)
    features(look)
    style = look["style"]
    cut = {"side": side_hair, "curly": curly_hair, "slick": slick_hair, "receding": receding_hair, "long": long_hair, "buzz": cropped, "none": bald}
    if "ballcap" in look or "beanie" in look:
        cropped(look["hair"]) if style != "none" else bald(look["hair"])
    elif style in cut:
        cut[style](look["hair"])
    elif style == "shawl":
        shawl(look["scarf"], look["hair"], look.get("fringe",shade(look["scarf"],1.3)))
    elif style == "maghnaeh":
        maghnaeh(look["scarf"])
    elif style == "swept":
        swept_hair(look["hair"], look.get("tones",[shade(look["hair"],k) for k in (1.1,.95,1.25)]))
    elif style == "scarf":
        scarf(look["scarf"], look["hair"])
    elif style == "bald":
        bald(look["hair"])
    else:
        short_hair(look["hair"], "cap" in look)
    if look.get("tie"):
        loft([(1.03,.022,.007,0,.17),(1.06,.03,.008,0,.17),(1.3,.018,.008,0,.147),(1.43,.014,.008,0,.105),(1.452,.02,.01,0,.1)],look["tie"],chest,6,.6)
    if "stripes" in look:
        stripes(*look["stripes"], look["cut"] == "tee")
    if "apron" in look:
        apron(look["apron"])
    if "muffler" in look:
        muffler(look["muffler"])
    if "beanie" in look:
        beanie(look["beanie"])
    if "ballcap" in look:
        ball_cap(*look["ballcap"])
    if "hood" in look:
        hood(look["hood"])
    if "cap" in look:
        flat_cap(look["cap"])
    if "bag" in look:
        shoulder_bag(look["bag"])
    if "pack" in look:
        backpack(look["pack"])
    limbs(look, tone)
    if "girth" in look:
        girth(look["girth"])

    mesh = bpy.data.meshes.new(look.get("mesh","Shiraz "+person))
    mesh.from_pydata(vertices, [], [f for f,_ in faces])
    mesh.update()
    mesh.materials.append(material)
    body.data = mesh
    if person != "streetwear":
        body.name = "Shiraz_"+person
    for bone in body.parent.data.bones:
        body.vertex_groups.new(name=bone.name)
    attribute = mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="POINT")
    for i, (color, k) in enumerate(zip(colors, bake_shade(mesh))):
        # Shade in cloth and skin stays warm
        attribute.data[i].color = (color[0]*k**.86, color[1]*k, color[2]*k**.97, 1)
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
    for folder in (root / "art/characters", models):
        (folder / person).parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(root / f"art/characters/{person}.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(models / f"{person}.glb"), use_selection=True,
                              export_format="GLB", export_animations=False, export_yup=True)


# Everybody by folder and name. The player is shared; every city has a folder of its own, so its people are "tehran/name"
LOOKS = {
    "player/streetwear": dict(cut="tee", style="swept", skin="dc955f", hair="221b1a", top="262326", bottom="50678b", jeans=True, tone=.3,
                       nose="ce8557", ear="bc704d", cuff="1c1b1e", band="1c1b1e", collar="18171a", hem="425777", tones=["261e1c","201a19","2c221f"],
                       pocket="465f82", stitch="8291a5"),
    # Hafezieh guide: teal shirt under a dark waistcoat
    "shiraz/guide": dict(cut="shirt", style="short", skin="d08e5c", hair="2b2422", top="1f8189", bottom="45434a", vest="3f302b",
                  long=True, moustache=True, shoes="4a3226"),
    "shiraz/elder": dict(cut="shirt", style="short", skin="cf9468", hair="b9b6b2", brow="9d9996", top="eadfc8", bottom="6b4f3b",
                  moustache=True, cap="7d7a78", shoes="4d3527"),
    "shiraz/lady": dict(cut="coat", style="scarf", skin="e2a577", hair="2a1f1d", top="2b2c35", bottom="24242b", scarf="212229",
                 bag="c98f52", long=True, shoes="26242a", tone=.2),
    "shiraz/mina": dict(cut="coat", style="scarf", skin="dda072", hair="4a2f22", top="4f7f7c", bottom="39424f", scarf="e6d3b8",
                 bag="8a4f3a", long=True, jeans=False),
    "shiraz/nika": dict(cut="coat", style="scarf", skin="e4aa7e", hair="33221d", top="b5626b", bottom="4a5f80", scarf="4b3b55",
                 long=True, glasses=True, jeans=False),
    "shiraz/student": dict(cut="tee", style="swept", skin="d9935f", hair="2e211c", top="d9a441", bottom="3f4a5c", jeans=True, pack="3d5b4c"),
    "shiraz/clerk": dict(cut="shirt", style="short", skin="d2925f", hair="2a2220", top="a9c3da", bottom="4b4f5c", long=True,
                  glasses=True, shoes="33282a"),
    # Haj Rahim, carpet seller in Vakil Bazaar
    "shiraz/merchant": dict(cut="shirt", style="short", skin="c98d5f", hair="8d8986", brow="6f6a66", top="e9e2d3", bottom="3f3a3a", vest="7a4028",
                     long=True, beard=True, moustache=True, cap="3a3230", shoes="33241c"),
    "shiraz/reza": dict(cut="shirt", style="short", skin="c98753", hair="1f1918", top="8f3d38", bottom="55698a", jeans=True, beard=True),
    # Neighbours of every age and build
    "shiraz/baba": dict(cut="tee", style="bald", skin="cf8f5e", hair="4a4340", top="55808f", band="3d6271", collar="f0e8d8", bottom="5a5148", moustache=True, shoes="3a2a20", girth=1.0),
    "shiraz/suit": dict(cut="shirt", style="short", skin="d3966a", hair="77716d", brow="4a4542", top="f1eee6", vest="3b4458", sleeve="3b4458", tie="8a2f3b", bottom="363e50",
                 long=True, glasses=True, cuff="f1eee6", shoes="241c19", girth=.35),
    "shiraz/hoodie": dict(cut="tee", style="swept", skin="d49160", hair="1d1716", top="3f7d5a", hood="3f7d5a", bottom="34373f", long=True, beard=True, tone=.2, shoes="e9e4da"),
    "shiraz/chador": dict(cut="chador", style="scarf", skin="dba077", hair="2a201e", top="1c1b22", bottom="1c1b22", scarf="4a4450", long=True, shoes="1c1a1c"),
    "shiraz/granny": dict(cut="coat", style="scarf", skin="d6a07a", hair="b5b0aa", brow="8f8883", top="6b5a78", bottom="38343c", scarf="c9b28f", long=True, glasses=True, shoes="2a2424", girth=.75),
    "shiraz/sara": dict(cut="coat", style="scarf", skin="e6b08a", hair="5a3626", top="c69a62", bottom="2e3442", scarf="b03a3f", long=True, shoes="7a4a30", girth=-.35),
    "shiraz/kid": dict(cut="tee", style="swept", skin="dd9a68", hair="2a1d19", top="d8432f", band="f1eee6", collar="f1eee6", bottom="41618c", jeans=True, pack="2f7fb8"),
    "shiraz/girl": dict(cut="coat", style="scarf", skin="e4aa7e", hair="33221d", top="3f5a86", bottom="2f3c58", scarf="e8e6e2", long=True, pack="d0688f", shoes="f0ebe0", girth=-.2),
    # Everybody below appears once as well: nobody in the city shares a figure with anyone else
    "shiraz/omid": dict(cut="shirt", style="side", skin="cf8d5b", hair="2f211a", top="c9cfb4", bottom="5b4a3d", long=True, moustache=True, shoes="3b2a20", jaw=1.08, beak=1.15, fit=-.08, watch="2b2628"),
    "shiraz/leila": dict(cut="coat", style="shawl", skin="e0a679", hair="6a4129", top="34506e", bottom="23262e", scarf="e2a23c", fringe="b5472f", long=True, shoes="8a5a3c", length=.12, lips="b2514c", jaw=.92, fit=-.16),
    "shiraz/zahra": dict(cut="coat", style="scarf", skin="d89a6b", hair="211816", top="8a3f52", bottom="2d2b33", scarf="efe2cf", trim="d9b36a", long=True, shoes="2a2424", girth=.3, lips="a84a48", brows=1.3),
    "shiraz/hakim": dict(cut="shirt", style="none", skin="c4875a", hair="d9d5cf", brow="b9b4ad", top="d7dccf", bottom="4a4a44", vest="4c5a43", sleeve="d7dccf", long=True, beard="long", moustache=True, shoes="2f221b", chin=.004, beak=1.2, beanie="f0ead9"),
    "shiraz/jamshid": dict(cut="tee", style="curly", skin="b97a4b", hair="191413", top="d8cfbb", band="a8472f", collar="a8472f", bottom="6c6a4d", beard="stubble", girth=.45, shoes="e8e2d6", watch="7a5a34", brows=1.35, stripes=("a8472f",3)),
    "shiraz/parisa": dict(cut="coat", style="shawl", skin="ebb890", hair="8a5a34", top="7d8f5a", bottom="4c4438", scarf="f3efe6", fringe="7d8f5a", long=True, shoes="5a3c2a", girth=-.3, length=.07, lips="c25b52", bag="5a3c2a", eyes="4a5a3a"),
    "shiraz/arash": dict(cut="shirt", style="long", skin="d29463", hair="33231b", top="2f3340", bottom="7a6a52", long=True, beard="goatee", moustache=True, shoes="6b4a30", jaw=.95, fit=-.18),
    "shiraz/taraneh": dict(cut="coat", style="shawl", skin="dc9f70", hair="2a1c18", top="c9774b", bottom="2f3a4c", scarf="2f6f73", fringe="e9c46a", long=True, glasses=True, shoes="efe7da", length=.16, lips="a9453f", fit=-.2),
    "shiraz/fruiterer": dict(cut="shirt", style="receding", skin="c07f50", hair="3a302b", top="b9553a", bottom="4b4740", long=False, moustache=True, apron="3f6b4b", shoes="2f241d", girth=.8, jaw=1.12, beak=1.2, brows=1.4),
    "shiraz/icecream": dict(cut="shirt", style="side", skin="cd8f60", hair="6d6460", brow="544c48", top="f3f1ea", bottom="35404f", long=True, moustache=True, apron="d9596a", ballcap=("f3f1ea","d9596a"), shoes="f0ebe0", girth=.4),
    "shiraz/siavash": dict(cut="tee", style="slick", skin="d99a69", hair="241a17", top="ece7dc", band="ece7dc", collar="2c3f63", bottom="2c3f63", jeans=True, stripes=("2c3f63",5), shoes="c9503a", beard="stubble", watch="c9a24a", fit=-.12),
    "shiraz/bahar": dict(cut="coat", style="maghnaeh", skin="e8b184", hair="3a261d", top="e58fa5", bottom="6b7fa8", scarf="fbf6ee", trim="fbf6ee", long=True, shoes="d9596a", pack="f0c04a", girth=-.2, length=.05, jaw=.95),
    "shiraz/mehdi": dict(cut="shirt", style="buzz", skin="b8784a", hair="16110f", top="7fa6a0", bottom="3a4038", long=True, beard="stubble", shoes="5c4030", jaw=1.1, brows=1.3, fit=.06),
    "shiraz/kaveh": dict(cut="tee", style="curly", skin="d6975f", hair="5a3a24", top="7a3b63", hood="7a3b63", bottom="8c95a3", jeans=True, long=True, shoes="2b2d33", glasses=True, tone=.18),
    "shiraz/pouya": dict(cut="tee", style="buzz", skin="dfa473", hair="2b1e19", top="2f8f9f", band="f4f0e4", collar="f4f0e4", bottom="c2a77c", ballcap=("27323f","e0a53a"), pack="c2503a", shoes="f4f0e4", jaw=.94, fit=.08),
    "shiraz/grocer": dict(cut="shirt", style="slick", skin="ca8a5a", hair="8f8781", brow="5d5550", top="9fb4cf", bottom="53483f", long=True, vest="5b3f56", beard="stubble", apron="e9dfc9", shoes="30261f", girth=.55, beak=1.25),
    "shiraz/nane": dict(cut="chador", style="scarf", skin="cf9670", hair="cfcac3", brow="a9a29a", top="4a4f6b", bottom="2b2a33", scarf="e8dccb", long=True, glasses=True, shoes="4a3a30", jaw=1.06),
    "shiraz/baker": dict(cut="tee", style="none", skin="c98a58", hair="2f2521", top="f4f1e8", band="dcd6c8", collar="dcd6c8", bottom="cfc8b8", beanie="fbf8f0", apron="b88a4e", moustache=True, shoes="6d5a49", girth=.5, brows=1.3),
    "shiraz/azam": dict(cut="coat", style="maghnaeh", skin="d49a6e", hair="2a201c", top="4b5a4a", bottom="2c302d", scarf="26302b", long=True, shoes="26221f", girth=.45, bag="b5793f", trim="26302b"),
    "shiraz/farid": dict(cut="tee", style="swept", skin="c9874f", hair="17120f", top="c62f38", band="f2efe6", collar="f2efe6", bottom="23262d", beard="goatee", shoes="f0ede4", tones=["1c1613","130f0d","251c18"], stripes=("f2efe6",2), jaw=1.05),
    "shiraz/nader": dict(cut="shirt", style="receding", skin="d59b6c", hair="564b45", top="dfe6ec", vest="7a6a58", sleeve="7a6a58", bottom="39404d", long=True, glasses=True, moustache=True, shoes="4a2f22", girth=.6, cuff="dfe6ec"),
    "shiraz/hashem": dict(cut="shirt", style="short", skin="bf8154", hair="e6e2dc", brow="cfcac3", top="8c8f86", bottom="4d4238", vest="2f3b4a", sleeve="2f3b4a", long=True, moustache=True, cap="4a5568", shoes="2a201a", beak=1.3, jaw=.93, muffler="a33d35"),
    "shiraz/mahin": dict(cut="coat", style="shawl", skin="dda377", hair="4a3228", top="a3486a", bottom="3a3340", scarf="3f3a5c", fringe="d9b36a", long=True, shoes="3a2a30", girth=.35, lips="b0484d", bag="d9b36a"),
    "shiraz/shirin": dict(cut="coat", style="shawl", skin="f0c199", hair="b07a45", top="e8dcc6", bottom="6b7d92", scarf="8fb0a9", fringe="ffffff", long=True, shoes="b9835a", length=.1, glasses=True, lips="c9605a", eyes="3d5a6b", fit=-.15),
    "shiraz/babak": dict(cut="shirt", style="curly", skin="c58453", hair="201815", top="e0b04e", vest="33302f", sleeve="33302f", bottom="4a5f86", jeans=True, long=True, beard=True, shoes="8a6a4a", fit=-.1),
    "shiraz/sina": dict(cut="tee", style="side", skin="dea06e", hair="6a4528", top="4f7fb5", hood="4f7fb5", bottom="2d3036", long=True, shoes="e8e2d6", muffler="e9e2d0", fit=-.16),
    "shiraz/roya": dict(cut="coat", style="maghnaeh", skin="e2ab80", hair="2f211b", top="27455c", bottom="1f2a36", scarf="182430", long=True, glasses=True, shoes="1d1c20", bag="c0462f", length=.06, lips="a84f4a"),
    "shiraz/dariush": dict(cut="shirt", style="slick", skin="d8a072", hair="3a2d27", top="e9eef4", vest="5c6b5a", sleeve="5c6b5a", tie="c98f2f", bottom="46524a", long=True, cuff="e9eef4", shoes="3a241a", beard="stubble", watch="c9ccd0", jaw=1.04),
    # Chamran hotel: doorman, receptionist and two guests
    "shiraz/porter": dict(cut="shirt", style="short", skin="c98955", hair="2a201b", top="f4efe2", vest="7a2230", sleeve="7a2230", tie="d9b04a", bottom="2a2226", long=True, moustache=True,
                   cuff="d9b04a", cap="7a2230", shoes="1d1718", jaw=1.06, brows=1.2, fit=.04),
    "shiraz/reception": dict(cut="coat", style="maghnaeh", skin="e6b186", hair="2c1d18", top="1f5f66", bottom="1f2b30", scarf="17454b", trim="d9b04a", long=True, shoes="1c2224", lips="b84f52", length=.09, fit=-.14, jaw=.94),
    "shiraz/traveller": dict(cut="shirt", style="side", skin="e0a87c", hair="9a7448", brow="7a5a38", top="d6e0c8", bottom="b59d78", long=False, beard=True, glasses=True, pack="5a6b3f", shoes="7a5636", watch="2b2d33", jaw=1.02, beak=1.1),
    "shiraz/golnar": dict(cut="coat", style="shawl", skin="d99c6f", hair="7a2f22", top="f0e4d0", bottom="8a6a56", scarf="7a4a8a", fringe="e9b8c8", long=True, shoes="c9a24a", length=.18, lips="b03a4a", bag="7a4a8a", eyes="4a3a26", fit=-.1),
    "shiraz/milad": dict(cut="tee", style="swept", skin="cc8c58", hair="7a5230", top="e07b39", band="3b3b40", collar="3b3b40", bottom="5f6b4e", tones=["835a36","6d4829","936642"], pack="33363d", shoes="3b3b40", beard="stubble", fit=.1),
    # Airport Road: keeper of the mosque, gardener of Eram, airline desk and pilot
    "shiraz/keeper": dict(cut="shirt", style="short", skin="c78a5c", hair="ece8e0", brow="c9c4bb", top="d9d2c0", bottom="4a4038", vest="2f5d50", long=True, beard="long", moustache=True, cap="f2eee4", shoes="3a2b20", beak=1.15, jaw=.96),
    "shiraz/gardener": dict(cut="shirt", style="receding", skin="b67648", hair="5a4a3e", top="6f8f4e", bottom="5b4b36", long=True, moustache=True, apron="7d6a45", ballcap=("c9b27a","6f8f4e"), shoes="3d3a2c", girth=.3, brows=1.3, jaw=1.08),
    "shiraz/agent": dict(cut="coat", style="maghnaeh", skin="e3ab7f", hair="33211a", top="1f3a5f", bottom="1c2737", scarf="16263d", trim="d2a23c", long=True, shoes="17191f", lips="b5504f", length=.04, fit=-.12, jaw=.93, eyes="4a3524"),
    "shiraz/pilot": dict(cut="shirt", style="slick", skin="d09464", hair="2c2522", top="f3f5f7", tie="15181f", bottom="1d2536", long=True, cap="1a2438", shoes="16171b", watch="c9ccd0", jaw=1.07, fit=.02),
}
# Name people or whole cities after `--` to rebuild only those: blender ... --python scripts/author-player.py -- shiraz/guide tehran
chosen = argv[argv.index("--")+1:] if "--" in argv else [""]
people = [person for person in LOOKS if any(name in ("", person, person.split("/")[0]) for name in chosen)]
assert people, f"nobody is called {chosen}"
for person in people:
    author(person, LOOKS[person])
