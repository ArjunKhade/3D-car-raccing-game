"""Run Blender in background with --python art/build_assets.py from the project root."""
import os
import math as m
import random as r
import bpy
from mathutils import Vector as V

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def path(name):
    return os.path.join(root, name)

def export(name):
    bpy.ops.export_scene.gltf(filepath=path('public/models/' + name + '.glb'),
                              export_materials='NONE', export_texcoords=False,
                              export_animations=False, export_cameras=False)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=path('public/models/ferrari.glb'))
# Bake the supplied car's transforms and simplify each surface before combining by finish.
groups = {}
objects = list(bpy.context.scene.objects)
for obj in objects:
    if obj.type != 'MESH':
        continue
    name = obj.name.split('.')[0]
    if name.startswith('steering') or name in ('carpet','leather','brakes','wipers','brake','nuts','blue','centre'):
        continue
    finish = {'body':'paint','lights_red':'tail','glass':'windows','chrome':'alloy',
              'metal':'alloy','lights':'alloy','leds':'alloy'}.get(name, 'carbon')
    if name.startswith('rim'):
        finish = 'alloy'
    mod = obj.modifiers.new('Race LOD','DECIMATE')
    mod.ratio = {'paint':.104, 'windows':.12, 'tail':.054}.get(finish, .04)
    if name == 'tire':
        mod.ratio = .24
    dep = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(dep)
    mesh = evaluated.to_mesh()
    verts, faces = groups.setdefault(finish, ([], []))
    base = len(verts)
    verts.extend(evaluated.matrix_world @ v.co for v in mesh.vertices)
    faces.extend(tuple(base+i for i in f.vertices) for f in mesh.polygons)
    evaluated.to_mesh_clear()

def make(name, verts, faces, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True]*len(mesh.polygons))
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

bpy.ops.wm.read_factory_settings(use_empty=True)
for name,(verts,faces) in groups.items():
    make(name,verts,faces,True)
export('rival')
bpy.ops.wm.read_factory_settings(use_empty=True)
r.seed(23)
sin,cos = m.sin,m.cos
def radial(a):
    return V((cos(a),sin(a),0))
up = V((0,0,1))
def stem(t):
    return V((.85*t*t,.32*sin(t*4),9*t))
verts,faces=[],[]
for i in range(25):
    t=i/24
    radius=.13+.13*(1-t)**6+.1*t**8+.018*(i%2)
    for k in range(7):
        verts.append(stem(t)+radius*radial(k*m.tau/7))
        if i:
            a=7*i+k
            b=7*i+(k+1)%7
            faces.append((a-7,b-7,b,a))
make('Trunk',verts,faces)
verts,faces=[],[]
for i in range(25):
    a=i*2.4
    side=radial(a+m.pi/2)
    t=i/25
    length=r.uniform(2.7,3.7)*(1-.48*t**5)
    def spine(u):
        return stem(1)+length*(radial(a)*u+up*(u*(.44+t*1.4)-u*u*(1.22-.48*t))+side*.10*u*u)
    for k in range(10):
        u=k/10
        v=u+.1
        w=.46*sin(v*m.pi*.93)**.6
        for s in (-1,1):
            def edge(x):
                return spine(x)+w*r.uniform(.72,1.12)*(s*side+radial(a)*.55-up*r.uniform(.35,.97))
            start=len(verts)
            verts.extend([spine(u),spine(v),edge(v),edge(u)])
            faces.append(tuple(range(start,start+4)))
make('Fronds',verts,faces)
bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3)
cliff=bpy.context.object
cliff.name='Cliff'
for v in cliff.data.vertices:
    x,y,z=v.co
    v.co=V((x*.83+.24*z,y*1.25,z))*r.uniform(.87,1.09)
# Keep the editable sources laid out side by side.
cliff.location.x=-4
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=path('art/Coast.blend'),compress=True)
cliff.location.x=0
export('coast')