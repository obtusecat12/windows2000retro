"""Blender 5.3.1 - run from repo root: blender -b -t 4 -P scripts/palm_vanity.py
Local dimensions in metres. Material slots are linked to separate maps in palmFittings.ts.
"""
import bpy, math, random, os
from math import sin,cos,pi,tau,sqrt
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(80)
rnd=random.uniform
parts={}
zone='Cabinet'
def mat(name,color,metal=0,rough=.44):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(*color,1)
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metal
    m.metallic=metal
    m.roughness=rough
    return m
wood=mat('koa',(.62,.43,.29))
cane=mat('cane',(.55,.36,.21),0,.7)
slab=mat('stone',(.89,.9,.87),0,.31)
brass=mat('brass',(.55,.36,.18),.92,.23)
silver=mat('nickel',(.68,.61,.51),.96,.19)
copper=mat('copper',(.91,.77,.67),.84,.29)
dark=mat('ebony',(.038,.016,.009),0,.6)
cream=mat('linen',(.97,.94,.89),0,.87)
shell=mat('conch',(.96,.61,.39),0,.36)
jade=mat('glaze',(.202,.33,.13),0,.21)
ivory=mat('ivory',(.84,.8,.65),0,.28)
leaf=mat('leaf',(.055,.19,.017),0,.43)
lime=mat('lime',(.34,.49,.025))
petal=mat('lily',(.96,.88,.68))
gold=mat('pollen',(1,.42,.01))
amber=mat('amber',(.27,.074,.015),0,.22)
blue=mat('mint',(.023,.35,.36),0,.28)
pink=mat('coral',(.8,.19,.12))
def P(p):return Vector((p[0],-p[1],p[2]))
def add(o,m):
    o.data.materials.append(m)
    parts.setdefault((zone,m.name),[]).append(o)
    return o
def box(m,p,d,b=.005,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=P(p))
    o=add(bpy.context.object,m)
    o.scale=d
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    # measured box projection, long grain follows the longest axis
    uv=o.data.uv_layers.active.data
    for f in o.data.polygons:
        a=max(range(3),key=lambda j:abs(f.normal[j]))
        i,j=[k for k in range(3) if k!=a]
        if d[i]<d[j] and m==wood:i,j=j,i
        for l in f.loop_indices:
            q=o.data.vertices[o.data.loops[l].vertex_index].co
            s=.19 if m==cane else .56 if m==wood else 1.55
            uv[l].uv=(q[i]/s+.5+p[0],q[j]/s+.5+p[2])
    if b:
        mod=o.modifiers.new('Roundover','BEVEL')
        mod.width=b;mod.segments=4 if b>.009 else 2
        mod.harden_normals=True
        o.modifiers.new('Face weights','WEIGHTED_NORMAL')
        bpy.ops.object.convert(target='MESH')
    o.rotation_euler.z=angle
    return o
def grid(m,n,k,fun,rep=(1,1),invert=False):
    v=[];faces=[];uv=[]
    for j in range(k+1):
        for i in range(n+1):
            v.append(P(fun(i/n,j/k)))
            uv.append((i/n*rep[0],j/k*rep[1]))
            a=j*(n+1)+i
            if i*j:
                face=[a-n-2,a-n-1,a,a-1]
                faces.append(face if invert else face[::-1])
    mesh=bpy.data.meshes.new(m.name)
    mesh.from_pydata(v,[],faces)
    layer=mesh.uv_layers.new()
    for l in mesh.loops:layer.data[l.index].uv=uv[l.vertex_index]
    for f in mesh.polygons:f.use_smooth=True
    o=bpy.data.objects.new(m.name,mesh);bpy.context.collection.objects.link(o)
    return add(o,m)
def turn(m,x,y,z,profile,s=1,sy=1,n=48,rep=(1,1),flute=0):
    def point(t,u):
        r,h=profile[round(u*(len(profile)-1))]
        r*=1+flute*cos(t*tau*28)
        return (x+s*r*cos(t*tau),y+s*sy*r*sin(t*tau),z+s*h)
    return grid(m,n,len(profile)-1,point,rep)
def pipe(m,ps,r=.006):
    data=bpy.data.curves.new('Bend','CURVE')
    data.dimensions='3D'; data.resolution_u=5;data.bevel_depth=r;data.bevel_resolution=2;data.use_fill_caps=True
    sp=data.splines.new('BEZIER');sp.bezier_points.add(len(ps)-1)
    for bp,p in zip(sp.bezier_points,ps):
        bp.co=P(p);bp.handle_left_type=bp.handle_right_type='AUTO'
    o=bpy.data.objects.new('Pipe',data);bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target='MESH')
    return add(o,m)
def ball(m,x,y,z,r,sy=1,h=1):
    turn(m,x,y,z,[(r*cos(i*pi/12),h*r*sin(i*pi/12)) for i in range(-6,7)],sy=sy,n=24)
box(dark,(0,.364,.44),(1.48,.56,.682))
for y in [.13,.625]:
    for x in [-.715,.715]:
        turn(wood,x,y,.01,[(.04,0),(.055,.02),(.05,.05),(.042,.06),(.06,.115),(.052,.17),(.052,.75),(.064,.765),(.064,.79)],rep=(1,2))
        for z in [.166,.715,.755]:
            turn(brass,x,y,z,[(.052,0),(.055,.002),(.055,.009),(.052,.011)])
for h in [.157,.465,.755]:
    box(wood,(0,.365,h),(1.52,.608,.055),.009)
for side in [-1,1]:
    box(cane,(.746*side,.36,.451),(.012,.46,.565))
    for h in [.30,.605]:
        x=.346*side
        y=.68+(.012 if h>.5 and side>0 else 0)
        box(wood,(x,y-.018,h),(.68,.054,.28),.009)
        box(cane,(x,y+.012,h),(.595,.009,.208),.004)
        for a in [-1,1]:
            box(wood,(x,y+.02,h+a*.108),(.625,.024,.019))
            box(wood,(x+a*.301,y+.02,h),(.022,.024,.222))
        for dx in [-.045,.045]:
            ball(brass,x+dx,y+.045,h+.014,.016)
        pipe(brass,[(x-.045,y+.044,h+.014),(x-.037,y+.064,h-.024),(x,y+.07,h-.032),(x+.037,y+.064,h-.024),(x+.045,y+.044,h+.014)],.006)
box(slab,(0,.372,.81),(1.604,.688,.063),.025)
box(slab,(0,.053,.878),(1.582,.046,.092),.011)
# continuous raised vessel with rolled rim and inner drain
zone='Basin'
turn(copper,0,.421,.842,[(.001,0),(.142,0),(.149,.004),(.153,.011),(.153,.018),(.168,.022),(.193,.033),(.214,.058),(.239,.126),(.244,.135),(.252,.138),(.254,.144),(.252,.149),(.244,.15),(.239,.144),(.236,.138),(.208,.063),(.19,.041),(.154,.026),(.03,.024),(.001,.023)],sy=.87,n=128,rep=(3,1),flute=.0016)
turn(silver,0,.421,.866,[(.031,0),(.031,.002),(.024,.005),(.023,.002),(.02,.007),(.001,.008)])
for a in [-1,1]:
    for d in [-1,1]:ball(brass,a*.24,.421+d*.042,.97,.013)
    pipe(copper,[(a*.234,.378,.965),(a*.269,.354,1.009),(a*.28,.367,1.043),(a*.277,.416,1.054),(a*.28,.473,1.043),(a*.269,.487,1.008),(a*.234,.464,.965)],.011)
zone='Tap'
for i in [-1,0,1]:
    x=.136*i
    turn(silver,x,.144,.842,[(.04,0),(.04,.007),(.038,.011),(.03,.012),(.026,.018),(.022,.04),(.021,.052),(.027,.057),(.027,.063),(.019,.069),(.014,.073),(.014,.094 if i else .252),(.01,.095 if i else .254)])
    if i:
        ball(brass,x,.144,.938,.022)
        for a in [-1,1]:
            pipe(silver,[(x-.048*a,.144,.938),(x+.048*a,.144,.938)] if a==1 else [(x,.096,.938),(x,.192,.938)],.007)
            ball(silver,x+.048*a,.144,.938,.011)
            ball(silver,x,.144+.048*a,.938,.011)
        ball(ivory,x,.144,.958,.011,1,.5)
    else:
        for h in [.94,1.059,1.088]:turn(brass,0,.144,h,[(.014,0),(.019,.003),(.019,.009),(.014,.011)])
        pipe(silver,[(0,.144,1.082),(0,.149,1.113),(0,.19,1.128),(0,.33,1.128),(0,.374,1.112),(0,.376,1.093)],.016)
        turn(brass,0,.376,1.079,[(.018,0),(.019,.003),(.019,.017),(.016,.022)])
# carved mirror frame, shell wall lights
zone='LookingGlass'
for a in [-1,1]:
    box(wood,(a*.425,.068,1.586),(.083,.079,.962),.018)
    box(wood,(0,.068,1.586+a*.437),(.815,.078,.089),.018)
    for x in [.383,.46]: box(brass,(a*x,.109,1.586),(.004,.004,.81),.001)
    for i in range(7):
        z=1.165+.14*i
        pipe(dark,[(a*(.425+.024*sin(j*pi/5)),.108,z+.012*j) for j in range(11)],.002)
    for d in [-1,1]:ball(brass,a*.427,.109,1.586+d*.435,.013,.45)
    x=a*.61
    pipe(brass,[(x,.012,1.82),(x,.13,1.82),(x,.175,1.79),(x,.176,1.72)],.012)
    ball(brass,x,.022,1.82,.06,.32)
    zone='Shell'
    def conch(t,u):
        ang=t*tau
        r=(.011+.109*(1-u)**.64)*(.87+.13*cos(tau*3.4*u+ang)+.012*cos(ang*36+u*19))
        return (x+r*cos(ang),.18+r*sin(ang),1.611+.241*u+.018*sin(ang)*(1-u))
    grid(shell,72,64,conch,invert=True)
    ball(ivory,x,.18,1.627,.073,1,.49)
    zone='LookingGlass'
# tray and folded towels
zone='Towels'
turn(jade,-.538,.421,.842,[(.001,0),(.148,0),(.181,.013),(.185,.024),(.182,.028),(.17,.019),(.14,.012),(.001,.012)],sy=.69)
for x,y,r,h in [(-.638,.439,.045,.10),(-.536,.412,.06,.156),(-.432,.428,.041,.09)]:
    def roll(t,u):
        a=t*tau*3.3
        rr=r*(.04+.96*t)*(1+.014*sin(13*a))
        return x+rr*cos(a),y+rr*sin(a),.855+u*(h+.004*sin(3*a)+.005*cos(a))
    grid(cream,120,4,roll,rep=(3,1))
    turn(cream,x,y,.855,[(r,0),(r,h-.002),(.96*r,h),(.01,h-.006)],rep=(2,1))
    for j in range(-5,6):
        a=j*.113
        pipe(cream,[(x,y,.854+h*.9),(x+r*.85*sin(a),y+.008*cos(j*3),.854+h*1.18),(x+1.37*r*sin(a),y+.01*cos(j*3),.854+h+.75*r*cos(a))],r*.104)
zone='Bouquet'
turn(jade,-.545,.178,.842,[(.046,0),(.052,.018),(.075,.069),(.072,.101),(.039,.131),(.035,.172),(.04,.18),(.033,.18)])
for i in range(32):
    a=i*2.4
    reach=rnd(.12,.238);h=rnd(.085,.425);w=rnd(.008,.029)
    def blade(t,u):
        lateral=(2*t-1)*w*sin(pi*u)**.7
        return (-.545+cos(a)*reach*u+sin(a)*lateral,.182+.54*sin(a)*reach*u-cos(a)*lateral,1+h*u+.108*sin(pi*u)+abs(lateral)*.44)
    grid(leaf if i%4 else lime,4,12,blade)
for i,(x,y,h) in enumerate([(-.674,.19,1.264),(-.542,.238,1.332),(-.437,.201,1.21),(-.608,.246,1.175),(-.466,.19,1.397)]):
    pipe(leaf,[(-.55,.17,.96),(-.56,.177,1.095),(x,y,h)],.003)
    for j in range(6):
        a=j*pi/3+i
        def lily(t,u):
            l=.082*u;w=(t-.5)*.052*sin(pi*u)**.62
            return (x+cos(a)*l+sin(a)*w,y+.045*sin(pi*u*.84)+abs(w)*.31-.016*u,h+sin(a)*l-cos(a)*w)
        grid(petal if i in [1,2,4] else gold,6,10,lily)
        pipe(gold,[(x,y,h),(x+.016*cos(a),y+.054,h+.016*sin(a))],.0013)
        ball(amber,x+.016*cos(a),y+.054,h+.016*sin(a),.003)
zone='Wash'
turn(amber,.445,.204,.842,[(.035,0),(.041,.008),(.042,.116),(.037,.132),(.018,.143),(.016,.157)])
turn(dark,.445,.204,.99,[(.02,0),(.021,.018),(.009,.019),(.009,.045),(.016,.047)])
pipe(dark,[(.445,.204,1.035),(.413,.24,1.035),(.39,.265,1.028)],.006)
turn(ivory,.628,.241,.842,[(.038,0),(.045,.011),(.049,.135),(.041,.136),(.04,.012)],flute=.018,n=96)
for i,m in enumerate([pink,blue]):
    x=.61+i*.034;dx=.034*(2*i-1)
    pipe(m,[(x,.241,.91),(x+dx,.241,1.052),(x+dx*1.1,.243,1.116)],.007)
    box(ivory,(x+dx*1.08,.254,1.102),(.014,.018,.031),.002)
turn(ivory,.518,.526,.842,[(.06,0),(.097,.015),(.101,.025),(.096,.026),(.082,.014),(.001,.008)],sy=.64)
box(jade,(.523,.525,.877),(.112,.069,.034),.016,-.21)
# join static parts by material to limit draw calls
for (group,m),objs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1:bpy.ops.object.join()
    o=objs[0];o.name=group+'_'+m
    bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/palm/vanity.glb'),export_format='GLB',export_yup=True,export_materials='EXPORT')
