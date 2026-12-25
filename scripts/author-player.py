"""Authors the player and the townspeople on one shared 12-bone skeleton.

Run in Blender 4.5 from the repository root. Dimensions are in metres, +Z forward in game."""
from math import sin, cos, pi, copysign
from pathlib import Path
from random import Random
from sys import argv
import bpy
from mathutils import Vector, Color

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
    p.z += loose*.02*cos(3*a+4*y)
    if .9 < y < 1.4:
        p.x += (chance.random()-.5)*.02
        p.y += (chance.random()-.5)*.05
    if p.z < -.08:
        p.z -= .024 * max(0, 1-abs(y-1.03-1.22*p.x)/.085)
    p.y += loose*(.013*sin(3*a+1)+.012*sin(a))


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
    loft([(.842,.22,.182,0,0),(.866,.223,.182,0,0),(1.0,.207,.156,0,0),
          (1.19,.205,.142,0,0),(1.375,.211,.123,0,0),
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
        loft([(.862,.216,.174,0,0),(1.0,.204,.153,0,0),(1.19,.203,.141,0,0),(1.375,.209,.123,0,0),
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
    loft([(.485,.244,.2,0,0),(.62,.24,.194,0,0),(.76,.234,.184,0,0),(.88,.214,.17,0,0),(1.05,.172,.138,0,0),
          (1.2,.182,.137,0,.002),(1.33,.187,.122,0,0),(1.405,.158,.103,0,-.004),(1.47,.08,.076,0,0)],top,skirt,13,.92,tone=tone)
    loft([(.478,.246,.202,0,0),(.497,.245,.201,0,0)],shade(top,.78),skirt,13,.92)
    loft([(1.035,.179,.145,0,0),(1.075,.178,.144,0,0)],shade(top,.7),chest,13,.92)
    loft([(1.036,.02,.008,0,.146),(1.074,.02,.008,0,.146)],"b79a62",chest,8,.6)
    loft([(y,.009,.006,.018,z) for y,z in ((.52,.2),(.76,.184),(1.03,.143))],shade(top,.72),skirt,6,.6)
    loft([(.783,.15,.107,0,0),(.84,.17,.12,0,0),(.953,.15,.115,0,0)],look["bottom"],chest)


def features(look):
    skin, hair = look["skin"], look.get("brow",look["hair"])
    nose, ear = look.get("nose",shade(skin,.915)), look.get("ear",shade(skin,.83))
    loft([(1.44,.067,.066,0,0),(1.58,.058,.062,0,.006)],skin,mix(chest,head,1.49,1.56))
    if look["cut"] == "tee":
        loft([(.783,.151,.107,0,0),(.84,.186,.132,0,0),(.953,.174,.126,0,0)],look["bottom"],chest)

    # Jaw, cheekbones, brow and temples
    loft([(1.503,.043,.046,0,.055),(1.524,.074,.082,0,.033),(1.57,.096,.108,0,.014),
          (1.617,.11,.121,0,.006),(1.662,.112,.124,0,.002),(1.73,.102,.114,0,-.006),
          (1.774,.063,.079,0,-.008)],skin,head,16,.88)
    tube([(0,1.651,.12,.008),(0,1.598,.142,.014),(0,1.589,.128,.014)],nose,head)
    tube([(-.026,1.556,.12,.001),(0,1.553,.125,.003),(.026,1.556,.12,.001)],"904e3d",head)
    for s in (-1,1):
        oval(s*.11,1.603,-.002,.016,.033,.023,skin,head)
        oval(s*.122,1.603,.002,.006,.017,.012,ear,head)
        oval(s*.044,1.626,.119,.021,.009,.006,"fff3e3",head)
        oval(s*.043,1.626,.124,.008,.009,.004,"35201a",head)
        tube([(s*.022,1.651,.126,.004),(s*.05,1.657,.118,.007),(s*.074,1.65,.103,.002)],hair,head)
        tube([(s*.023,1.629,.125,.001),(s*.045,1.635,.125,.0025),(s*.066,1.628,.115,.001)],hair,head)
    if look.get("moustache"):
        for s in (-1,1):
            tube([(0,1.572,.131,.007),(s*.022,1.57,.127,.0085),(s*.043,1.56,.112,.003)],hair,head,6)
    if look.get("beard"):
        loft([(1.498,.036,.04,0,.062),(1.52,.078,.086,0,.034),(1.553,.095,.106,0,.016),(1.566,.1,.107,0,.013)],hair,head,16,.88)
        tube([(-.03,1.557,.124,.004),(0,1.555,.13,.006),(.03,1.557,.124,.004)],"904e3d",head)
    if look.get("glasses"):
        for s in (-1,1):
            ring = [(s*.046+.027*cos(a*pi/5),1.626+.02*sin(a*pi/5),.134-.05*abs(.027*cos(a*pi/5)*s)) for a in range(11)]
            tube([(*p,.0028) for p in ring],"2a2628",head,5)
            tube([(s*.072,1.63,.13,.0028),(s*.113,1.632,.06,.0028),(s*.118,1.622,.0,.0028)],"2a2628",head,5)
        tube([(-.02,1.63,.137,.0028),(.02,1.63,.137,.0028)],"2a2628",head,5)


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
        if long:
            loft([(1.03,.066,.07,s*.236,0),(1.108,.074,.079,s*.234,0),
                  (1.268,.076,.084,s*.213,0),(1.382,.07,.08,s*.187,0),
                  (1.433,.039,.056,s*.153,0)],top,joint_sleeve(upper,hand,chest),8,.92,tone=tone)
            loft([(.868,.047,.053,s*.233,.002),(.9,.056,.062,s*.235,.001),(.98,.063,.066,s*.236,0),
                  (1.07,.068,.072,s*.236,0),(1.12,.062,.066,s*.234,0)],top,mix(hand,upper,1.02,1.09),8,.92,tone=tone)
            loft([(.862,.05,.056,s*.233,.002),(.884,.053,.058,s*.234,.002)],cuff,hand,8,.92)
            loft([(.83,.032,.039,s*.233,.004),(.88,.034,.04,s*.232,.003)],skin,hand,10)
        else:
            loft([(1.088,.089,.104,s*.234,0),(1.108,.091,.105,s*.232,0),
                  (1.268,.085,.099,s*.211,0),(1.382,.076,.088,s*.187,0),
                  (1.433,.039,.056,s*.153,0)],top,mix(upper,chest,1.38,1.44),8,.92,tone=tone)
            loft([(1.086,.09,.105,s*.234,0),(1.103,.092,.106,s*.233,0)],cuff,upper,8,.92)
            loft([(.855,.033,.038,s*.232,.003),(.944,.045,.05,s*.235,0),
                  (1.024,.055,.055,s*.236,0),(1.085,.048,.051,s*.235,0),
                  (1.16,.056,.055,s*.23,0)],skin,mix(hand,upper,1.038,1.118),10)
        loft([(.764,.025,.045,s*.232,.01),(.809,.034,.052,s*.234,.009),
              (.866,.033,.04,s*.232,.004)],skin,hand,10,.8)
        # Four separate fingers, the little one curled most, and a thumb with its own ball
        for i, (length,curl) in enumerate([(.056,.036),(.071,.029),(.077,.024),(.069,.018)]):
            z, fan = -.031+i*.0245, (i-1.5)*.0035
            tube([(s*.234,.79,z*.92,.0125),(s*.236,.765,z,.0118),
                  (s*(.232-curl*.25),.788-length*.72,z+fan,.0102),(s*(.231-curl),.782-length,z+fan*1.4,.0088),
                  (s*(.229-curl*1.45),.779-length*1.04,z+fan*1.5,.0045)],skin,hand,6,True)
        tube([(s*.224,.838,.026,.017),(s*.216,.812,.05,.0175),(s*.209,.786,.066,.0135),(s*.205,.762,.074,.0112),(s*.203,.75,.077,.005)],skin,hand,7,True)

        thigh, shin, foot = "Thigh"+side, "Shin"+side, "Foot"+side
        knee, hip = mix(shin,thigh,.405,.537), mix(thigh,chest,.705,.89)
        def leg(y, _=0):
            return hip(y) if y > .6 else knee(y)
        x = s*.112

        def creases(p, a, y):
            if y < .28 or .39 < y < .53:
                p.y += .016*sin(a+s*16*y)
            if .14 < y < .8:
                p.y += (chance.random()-.5)*.045
                p.x += (chance.random()-.5)*.012
                p.z += (chance.random()-.5)*.02

        # Loose straight leg that breaks over the shoe
        loft([(.09,.103,.122,x,0),(.17,.108,.13,x,.002),(.29,.103,.122,x,-.008),
              (.41,.106,.122,x,-.002),(.52,.108,.126,x,0),(.67,.108,.13,x,0),
              (.79,.104,.13,x,0),(.86,.093,.122,s*.099,0),(.938,.072,.103,s*.088,0)],
             denim,leg,9,.88,creases,tone=look.get("fold",.17))
        loft([(.087,.104,.123,x,0),(.102,.105,.124,x,.001)],hem,shin,9,.88,creases)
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
    bpy.ops.import_scene.gltf(filepath=str(models / "shiraz-player-lowpoly.glb"), bone_heuristic="BLENDER")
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
    if style == "swept":
        swept_hair(look["hair"], look.get("tones",[shade(look["hair"],k) for k in (1.1,.95,1.25)]))
    elif style == "scarf":
        scarf(look["scarf"], look["hair"])
    elif style == "bald":
        bald(look["hair"])
    else:
        short_hair(look["hair"], "cap" in look)
    if look.get("tie"):
        loft([(1.03,.022,.007,0,.17),(1.06,.03,.008,0,.17),(1.3,.018,.008,0,.147),(1.43,.014,.008,0,.105),(1.452,.02,.01,0,.1)],look["tie"],chest,6,.6)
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
    bpy.ops.wm.save_as_mainfile(filepath=str(root / f"art/characters/shiraz-{person}.blend"), compress=True)
    bpy.ops.export_scene.gltf(filepath=str(models / f"shiraz-{person}.glb"), use_selection=True,
                              export_format="GLB", export_animations=False, export_yup=True)


LOOKS = {
    "streetwear": dict(cut="tee", style="swept", skin="dc955f", hair="221b1a", top="262326", bottom="50678b", jeans=True, tone=.3,
                       nose="ce8557", ear="bc704d", cuff="1c1b1e", band="1c1b1e", collar="18171a", hem="425777", tones=["261e1c","201a19","2c221f"],
                       pocket="465f82", stitch="8291a5"),
    # Hafezieh guide: teal shirt under a dark waistcoat
    "guide": dict(cut="shirt", style="short", skin="d08e5c", hair="2b2422", top="1f8189", bottom="45434a", vest="3f302b",
                  long=True, moustache=True, shoes="4a3226"),
    "elder": dict(cut="shirt", style="short", skin="cf9468", hair="b9b6b2", brow="9d9996", top="eadfc8", bottom="6b4f3b",
                  moustache=True, cap="7d7a78", shoes="4d3527"),
    "lady": dict(cut="coat", style="scarf", skin="e2a577", hair="2a1f1d", top="2b2c35", bottom="24242b", scarf="212229",
                 bag="c98f52", long=True, shoes="26242a", tone=.2),
    "mina": dict(cut="coat", style="scarf", skin="dda072", hair="4a2f22", top="4f7f7c", bottom="39424f", scarf="e6d3b8",
                 bag="8a4f3a", long=True, jeans=False),
    "nika": dict(cut="coat", style="scarf", skin="e4aa7e", hair="33221d", top="b5626b", bottom="4a5f80", scarf="4b3b55",
                 long=True, glasses=True, jeans=False),
    "student": dict(cut="tee", style="swept", skin="d9935f", hair="2e211c", top="d9a441", bottom="3f4a5c", jeans=True, pack="3d5b4c"),
    "clerk": dict(cut="shirt", style="short", skin="d2925f", hair="2a2220", top="a9c3da", bottom="4b4f5c", long=True,
                  glasses=True, shoes="33282a"),
    # Haj Rahim, carpet seller in Vakil Bazaar
    "merchant": dict(cut="shirt", style="short", skin="c98d5f", hair="8d8986", brow="6f6a66", top="e9e2d3", bottom="3f3a3a", vest="7a4028",
                     long=True, beard=True, moustache=True, cap="3a3230", shoes="33241c"),
    "reza": dict(cut="shirt", style="short", skin="c98753", hair="1f1918", top="8f3d38", bottom="55698a", jeans=True, beard=True),
    # Neighbours of every age and build
    "baba": dict(cut="tee", style="bald", skin="cf8f5e", hair="4a4340", top="55808f", band="3d6271", collar="f0e8d8", bottom="5a5148", moustache=True, shoes="3a2a20", girth=1.0),
    "suit": dict(cut="shirt", style="short", skin="d3966a", hair="77716d", brow="4a4542", top="f1eee6", vest="3b4458", sleeve="3b4458", tie="8a2f3b", bottom="363e50",
                 long=True, glasses=True, cuff="f1eee6", shoes="241c19", girth=.35),
    "hoodie": dict(cut="tee", style="swept", skin="d49160", hair="1d1716", top="3f7d5a", hood="3f7d5a", bottom="34373f", long=True, beard=True, tone=.2, shoes="e9e4da"),
    "chador": dict(cut="chador", style="scarf", skin="dba077", hair="2a201e", top="1c1b22", bottom="1c1b22", scarf="4a4450", long=True, shoes="1c1a1c"),
    "granny": dict(cut="coat", style="scarf", skin="d6a07a", hair="b5b0aa", brow="8f8883", top="6b5a78", bottom="38343c", scarf="c9b28f", long=True, glasses=True, shoes="2a2424", girth=.75),
    "sara": dict(cut="coat", style="scarf", skin="e6b08a", hair="5a3626", top="c69a62", bottom="2e3442", scarf="b03a3f", long=True, shoes="7a4a30", girth=-.35),
    "kid": dict(cut="tee", style="swept", skin="dd9a68", hair="2a1d19", top="d8432f", band="f1eee6", collar="f1eee6", bottom="41618c", jeans=True, pack="2f7fb8"),
    "girl": dict(cut="coat", style="scarf", skin="e4aa7e", hair="33221d", top="3f5a86", bottom="2f3c58", scarf="e8e6e2", long=True, pack="d0688f", shoes="f0ebe0", girth=-.2),
}
# Name people after `--` to rebuild only those: blender ... --python scripts/author-player.py -- guide elder
chosen = argv[argv.index("--")+1:] if "--" in argv else list(LOOKS)
for person in chosen:
    author(person, LOOKS[person])
