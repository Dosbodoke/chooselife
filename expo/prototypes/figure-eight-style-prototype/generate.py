"""THROWAWAY: three material studies of one Figure Eight follow-through pose.
Run: /Applications/Blender.app/Contents/MacOS/Blender -b -t 6 --python generate.py
Geometry is shared. This is a look-development study, not a verified tying lesson.
"""
import bpy, math, os, json
from mathutils import Vector
from pathlib import Path
OUT=Path(__file__).resolve().parent
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
# Open Figure Eight centerline, with explicit depth-separated crossings.
anchors=[(-6,0,.65),(-3,0,.65),(-1.8,-.02,.65),(-.6,-.25,.65),(.5,-.42,.65),(1.35,-.22,.65),(1.65,.45,.65),(1.45,1.08,.68),(.95,1.22,.9),(.5,.65,1.25),(.05,-.35,1.25),(-.6,-1.06,1.0),(-1.3,-1.05,.45),(-1.72,-.55,.1),(-1.65,.22,.1),(-1.15,.78,.1),(-.4,.94,.1),(.35,.8,.1),(1.15,.55,.1),(1.92,.65,.2),(2.45,.85,.55)]
def smooth(a,steps=24):
 a=[Vector(p) for p in a]; out=[]
 for i in range(len(a)-1):
  p0,p1,p2,p3=a[max(0,i-1)],a[i],a[i+1],a[min(len(a)-1,i+2)]
  for j in range(steps):
   t=j/steps
   out.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t))
 out.append(a[-1]);return out
base=smooth(anchors)
norms=[]
for i,p in enumerate(base):
 t=(base[min(i+1,len(base)-1)]-base[max(0,i-1)]).normalized(); norms.append(Vector((-t.y,t.x,0)).normalized())
p1=[p+n*.145 for p,n in zip(base,norms)]
p2=[p-n*.145 for p,n in zip(base,norms)]
# One continuous rope: standing section, knot, attachment loop, retrace, tail.
connector=smooth([p1[-1],(3.2,1.5,.58),(4.5,1.85,.6),(5.4,1.05,.6),(5.5,-.25,.6),(4.75,-1.5,.6),(3.6,-1.4,.6),(3.12,-.45,.55),(3.05,.45,.55),(2.8,.78,.55),p2[-1]],32)
# Shorter tail than standing portion, still long enough to inspect as an art study.
points=p1+connector[1:-1]+list(reversed(p2))[0:len(p2)-36]
# Rotated in-plane for a composed diagonal studio portrait.
a=math.radians(13)
points=[Vector((p.x*math.cos(a)-p.y*math.sin(a),p.x*math.sin(a)+p.y*math.cos(a),p.z)) for p in points]
verts=[]; faces=[]; uvs=[]; distances=[0]
for i in range(1,len(points)):distances.append(distances[-1]+(points[i]-points[i-1]).length)
R=.118; SIDES=32
for i,p in enumerate(points):
 t=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
 n=t.cross(Vector((0,0,1))).normalized(); b=t.cross(n).normalized()
 for j in range(SIDES):
  v=p+R*(math.cos(j*math.tau/SIDES)*n+math.sin(j*math.tau/SIDES)*b);verts.append(v)
for i in range(len(points)-1):
 for j in range(SIDES):
  k=(j+1)%SIDES;faces.append((i*SIDES+j,(i+1)*SIDES+j,(i+1)*SIDES+k,i*SIDES+k))
  uvs.extend([(distances[i],j/SIDES),(distances[i+1],j/SIDES),(distances[i+1],(j+1)/SIDES),(distances[i],(j+1)/SIDES)])
mesh=bpy.data.meshes.new('Shared rope mesh');mesh.from_pydata(verts,[],faces);mesh.update()
uv=mesh.uv_layers.new(name='Rope rest coordinates')
for i,co in enumerate(uvs):uv.data[i].uv=co
rope=bpy.data.objects.new('ONE continuous Figure Eight follow-through',mesh);bpy.context.collection.objects.link(rope)
for f in mesh.polygons:f.use_smooth=True
# End finish and marker sleeve are identical on all variants.
def plain(name,color,rough=.5):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=rough;return m
marker=plain('Working end marker',(.025,.06,.065))
for idx in [0,len(points)-1]:
 bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=R,location=points[idx]);cap=bpy.context.object;cap.name='Soft finished end';cap.data.materials.append(marker)
 for p in cap.data.polygons:p.use_smooth=True
# Short fitted sleeve follows the same centerline near the working end.
curve=bpy.data.curves.new('End sleeve','CURVE');curve.dimensions='3D';curve.bevel_depth=R*1.025;curve.bevel_resolution=5
sp=curve.splines.new('POLY');endpts=points[-15:-1];sp.points.add(len(endpts)-1)
for q,p in zip(sp.points,endpts):q.co=(*p,1)
sleeve=bpy.data.objects.new('Contrasting working end',curve);bpy.context.collection.objects.link(sleeve);sleeve.data.materials.append(marker)
def rope_mat(name,color,braid,rough):
 m=plain(name,color,rough);n=m.node_tree.nodes;l=m.node_tree.links;bs=n.get('Principled BSDF');bs.inputs['Sheen Weight'].default_value=.22 if braid else .07
 if braid:
  tc=n.new('ShaderNodeTexCoord');sep=n.new('ShaderNodeSeparateXYZ');l.new(tc.outputs['UV'],sep.inputs[0])
  def mathnode(op,a,b=None):
   q=n.new('ShaderNodeMath');q.operation=op
   if isinstance(a,(float,int)):q.inputs[0].default_value=a
   else:l.new(a,q.inputs[0])
   if b is not None:
    if isinstance(b,(float,int)):q.inputs[1].default_value=b
    else:l.new(b,q.inputs[1])
   return q.outputs[0]
  x=mathnode('MULTIPLY',sep.outputs['X'],65);y=mathnode('MULTIPLY',sep.outputs['Y'],math.tau*12)
  s1=mathnode('SINE',mathnode('ADD',x,y));s2=mathnode('SINE',mathnode('SUBTRACT',x,y));weave=mathnode('MULTIPLY',s1,s2)
  bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.3;bump.inputs['Distance'].default_value=.035;l.new(weave,bump.inputs['Height']);l.new(bump.outputs[0],bs.inputs['Normal'])
  ramp=n.new('ShaderNodeValToRGB');ramp.color_ramp.elements[0].position=.05;ramp.color_ramp.elements[0].color=(*[c*.52 for c in color],1);ramp.color_ramp.elements[1].position=.8;ramp.color_ramp.elements[1].color=(*color,1);l.new(mathnode('MULTIPLY_ADD',weave,.5),ramp.inputs[0]);l.new(ramp.outputs[0],bs.inputs['Base Color'])
 return m
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.12));floor=bpy.context.object;floor.name='Studio floor'
bpy.ops.object.camera_add(location=(0,-6.8,18.5));cam=bpy.context.object;target=Vector((-.15,.05,.5));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=13.1;bpy.context.scene.camera=cam
lights=[]
for name,loc,power,size in [('Key',(-3,1,8),1500,7),('Fill',(3,-4,6),650,6),('Rim',(1,5,5),1000,5)]:
 data=bpy.data.lights.new(name,'AREA');data.energy=power;data.shape='DISK';data.size=size;ob=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(ob);ob.location=loc;ob.rotation_euler=(Vector((0,0,0))-ob.location).to_track_quat('-Z','Y').to_euler();lights.append(ob)
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=24;scene.cycles.use_denoising=True
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='METAL'
scene.cycles.device=os.environ.get('KNOT_RENDER_DEVICE','CPU');scene.render.resolution_x=1440;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[1].default_value=.2
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG'
styles=[('A','Alpine braid',(.42,.085,.012),True,.52,(.48,.44,.36),(.025,.06,.065)),('B','Soft sculpt',(.12,.40,.32),False,.78,(.72,.79,.73),(.95,.33,.12)),('C','Night studio',(.64,.74,.8),True,.32,(.012,.022,.03),(.95,.2,.025))]
for key,name,col,braid,rough,ground,end in styles:
 rope.data.materials.clear();rope.data.materials.append(rope_mat(name,col,braid,rough));floor.data.materials.clear();floor.data.materials.append(plain('Ground '+key,ground,.83))
 marker.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*end,1)
 for light in lights:light.data.color=(1,1,1)
 if key=='C':lights[2].data.color=(.35,.67,1);lights[0].data.color=(1,.86,.7)
 scene.render.filepath=str(OUT/f'style-{key}.png');bpy.ops.wm.save_as_mainfile(filepath=str(OUT/f'style-{key}.blend'));bpy.ops.render.render(write_still=True)
(OUT/'geometry.json').write_text(json.dumps({'points':[list(p) for p in points],'radius':R,'status':'visual prototype; no instructional verification','same_geometry_all_styles':True}))
