import sys,os,time; sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..')); S=__import__('os').environ['OUT']+'/'
import numpy as np,bpy,bmesh; t=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.environ['BODY']); o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
print('in',time.time()-t,flush=True); b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6); print('open edges',sum(1 for e in b.edges if len(e.link_faces)!=2),'verts',len(b.verts),flush=True); b.to_mesh(o.data); b.free()
q=o.modifiers.new('d','DECIMATE'); q.ratio=500000/len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); print('dec',time.time()-t,flush=True)
P=np.empty(len(o.data.vertices)*3); o.data.vertices.foreach_get('co',P); F=np.empty(len(o.data.polygons)*3,int); o.data.loops.foreach_get('vertex_index',F); P=P.reshape(-1,3); np.savez(S+'light.npz',P=P,F=F.reshape(-1,3)); print(P.shape,P.min(0),P.max(0),time.time()-t,flush=True)
