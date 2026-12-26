"""Build the Alpine braid Figure Eight follow-through review animation.
Run from the repository root:
  /Applications/Blender.app/Contents/MacOS/Blender -b -t 8 --python tools/blender/figure-eight.py
Editable source and frames: release-artifacts/figure-eight/
Runtime poster and manifest: expo/assets/knots/figure-eight/
See tools/blender/README.md for encoding and review limitations.
"""
import bpy, math, os, json
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'release-artifacts/figure-eight'
ASSETS=ROOT/'expo/assets/knots/figure-eight'
OUT.mkdir(parents=True,exist_ok=True)
ASSETS.mkdir(parents=True,exist_ok=True)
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
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=8;scene.cycles.use_denoising=True
prefs=bpy.context.preferences.addons['cycles'].preferences;prefs.compute_device_type='METAL';prefs.get_devices()
for d in prefs.devices:d.use=d.type=='METAL'
scene.cycles.device=os.environ.get('KNOT_RENDER_DEVICE','CPU');scene.render.resolution_x=960;scene.render.resolution_y=600;scene.render.resolution_percentage=100
scene.world.use_nodes=True;scene.world.node_tree.nodes['Background'].inputs[1].default_value=.2
scene.view_settings.view_transform='AgX';scene.render.image_settings.file_format='PNG'

# Rebuild a fixed-topology animated rope; UV identity follows material positions.
import bisect, numpy as np
for ob in [rope,sleeve]+[o for o in bpy.data.objects if o.name.startswith('Soft finished end')]:
 bpy.data.objects.remove(ob,do_unlink=True)
path=points
arc=[0.]
for i in range(1,len(path)):arc.append(arc[-1]+(path[i]-path[i-1]).length)
# Measure nonlocal centerline clearance before selecting the tube radius.
a=np.array([list(p) for p in path]);d=np.linalg.norm(a[:,None,:]-a[None,:,:],axis=2);arcarr=np.array(arc)
d[np.abs(arcarr[:,None]-arcarr[None,:])<.85]=np.inf
clearance=float(d.min());R=min(.118,clearance*.44)
print('GEOMETRY minimum nonlocal centerline clearance',clearance,'rope radius',R,flush=True)
L=arc[-1];N=480;SIDES=20;FPS=12;END=360
# Arc milestones refer to the actual centerline, not arbitrary video percentages.
idx_base=len(p1)-1;idx_loop=idx_base+len(connector)-1
milestones=[(1,arc[70]),(24,arc[70]),(78,arc[300]),(90,arc[300]),(126,arc[idx_base]),(138,arc[idx_base]),(192,arc[idx_loop]),(204,arc[idx_loop]),(324,L),(360,L)]
def end_distance(frame):
 for (f0,s0),(f1,s1) in zip(milestones,milestones[1:]):
  if frame<=f1:
   t=max(0,(frame-f0)/(f1-f0));t=t*t*(3-2*t);return s0+(s1-s0)*t
 return L
lead=(path[1]-path[0]).normalized()
def sample(s):
 if s<0:return path[0]+lead*s
 i=min(len(path)-2,max(0,bisect.bisect_right(arc,s)-1));t=(s-arc[i])/(arc[i+1]-arc[i]);return path[i].lerp(path[i+1],t)
def pose(frame):
 end=end_distance(frame);centers=[sample(end-L+L*i/N) for i in range(N+1)];v=[]
 for i,p in enumerate(centers):
  t=(centers[min(N,i+1)]-centers[max(0,i-1)]).normalized();n=t.cross(Vector((0,0,1))).normalized();b=t.cross(n).normalized()
  for j in range(SIDES):v.append(p+R*(math.cos(j*math.tau/SIDES)*n+math.sin(j*math.tau/SIDES)*b))
 return v
faces=[];uvs=[]
for i in range(N):
 for j in range(SIDES):
  k=(j+1)%SIDES;faces.append((i*SIDES+j,(i+1)*SIDES+j,(i+1)*SIDES+k,i*SIDES+k));uvs.extend([(L*i/N,j/SIDES),(L*(i+1)/N,j/SIDES),(L*(i+1)/N,(j+1)/SIDES),(L*i/N,(j+1)/SIDES)])
faces.extend([tuple(reversed(range(SIDES))),tuple(N*SIDES+j for j in range(SIDES))])
mesh=bpy.data.meshes.new('Constant length rope');mesh.from_pydata(pose(1),[],faces);mesh.update();uv=mesh.uv_layers.new(name='Rope rest coordinates')
for i,co in enumerate(uvs):uv.data[i].uv=co
rope=bpy.data.objects.new('Figure Eight follow-through animated rope',mesh);bpy.context.collection.objects.link(rope)
mat=rope_mat('Alpine braid',(.42,.085,.012),True,.52);rope.data.materials.append(mat);rope.data.materials.append(marker)
for poly in mesh.polygons:
 poly.use_smooth=True
 if poly.index >= (N-5)*SIDES:poly.material_index=1
floor.data.materials.clear();floor.data.materials.append(plain('Warm sand',(.48,.44,.36),.83))
rope.shape_key_add(name='Basis')
# Each frame stores the evaluated centerline surface. No physics cache is required.
for f in range(1,END+1):
 key=rope.shape_key_add(name=f'Pose {f:03d}')
 coords=np.array([list(v) for v in pose(f)],dtype=np.float32).ravel();key.data.foreach_set('co',coords)
 for at,value in [(max(0,f-1),0),(f,1),(f+1,0)]:key.value=value;key.keyframe_insert('value',frame=at)
 key.value=0
# Two schematic textile tie-in points, each threaded by the attachment section.
strap=plain('Harness tie-in webbing',(.055,.09,.085),.8)
# Align a circular eye to the local rope tangent so the rope passes its opening.
for i in [idx_base+int(len(connector)*.42),idx_base+int(len(connector)*.52)]:
 center=path[i];tangent=(path[i+1]-path[i-1]).normalized()
 bpy.ops.mesh.primitive_torus_add(major_radius=.39,minor_radius=.085,major_segments=48,minor_segments=12,location=center)
 eye=bpy.context.object;eye.name='Schematic harness tie-in point';eye.rotation_euler=tangent.to_track_quat('Z','Y').to_euler();eye.data.materials.append(strap)
 for p in eye.data.polygons:p.use_smooth=True
 # Outer support tab makes the two eyes read as webbing rather than carabiners.
 bpy.ops.mesh.primitive_cube_add(size=1,location=center+Vector((.55,0,-.08)))
 tab=bpy.context.object;tab.name='Harness schematic support';tab.scale=(.5,.19,.1);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);tab.data.materials.append(strap)
 bevel=tab.modifiers.new('Rounded webbing','BEVEL');bevel.width=.09;bevel.segments=4
scene.render.fps=FPS;scene.frame_start=1;scene.frame_end=END
for frame,title in [(1,'Form the loop'),(90,'Wrap and thread'),(138,'Pass the tie-in points'),(204,'Retrace the original knot'),(324,'Inspect the paired strands')]:scene.timeline_markers.new(title,frame=frame)
scene.frame_set(END);scene.render.filepath=str(ASSETS/'poster.png');bpy.ops.render.render(write_still=True)
scene.frame_set(1);bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'figure-eight-follow-through.blend'))
manifest={'fps':FPS,'frames':END,'durationSeconds':END/FPS,'ropeLength':L,'radius':R,'minimumNonlocalCenterlineClearance':clearance,'style':'Alpine braid','reviewStatus':'Instructor review pending','representation':'Choreographed constant-length rope following a prescribed path; schematic tie-in points; loose final inspection pose, no load simulation','chapters':[{'start':0,'end':7.4,'key':'loop'},{'start':7.4,'end':11.4,'key':'thread'},{'start':11.4,'end':16.9,'key':'attachment'},{'start':16.9,'end':26.9,'key':'retrace'},{'start':26.9,'end':30,'key':'inspect'}]}
(ASSETS/'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
frames=OUT/'frames';frames.mkdir(exist_ok=True)
scene.frame_start=int(os.environ.get('KNOT_FIRST_FRAME','1'));scene.frame_end=int(os.environ.get('KNOT_LAST_FRAME',str(END)))
scene.render.filepath=str(frames/'frame-');bpy.ops.render.render(animation=True)
