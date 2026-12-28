"""the owner's 3 million faces -> one half of the body, fine and light, with everything the app needs on each point"""
import os,sys,time; import bpy,bmesh,numpy as np; from mathutils import kdtree; t0=time.time(); S=__import__('os').environ['OUT']+'/'
def say(*a): print(*a,round(time.time()-t0),flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.environ['BODY']); o=[x for x in bpy.context.scene.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); o.data.materials.clear()
b=bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b,verts=b.verts,dist=1e-6); bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(0,0,0),plane_no=(1,0,0),clear_inner=True); bmesh.ops.triangulate(b,faces=b.faces); b.to_mesh(o.data); b.free(); say('half',len(o.data.vertices))
M=np.load(S+'m.npz'); D=np.load(S+'full.npz'); P0=M['P']; t=kdtree.KDTree(len(P0)); [t.insert(p,i) for i,p in enumerate(P0)]; t.balance(); move=D['P']-P0; one=np.eye(11)[D['g']]
for name,tris in (('fine',720000),('light',120000)):
    q=o.modifiers.new('d','DECIMATE'); q.ratio=tris/len(o.data.polygons); bpy.ops.object.modifier_apply(modifier='d'); me=o.data
    v=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',v); v=v.reshape(-1,3)*17.5; f=np.empty(len(me.polygons)*3,int); me.loops.foreach_get('vertex_index',f); f=f.reshape(-1,3); e=np.sort(np.r_[f[:,:2],f[:,1:],f[:,[0,2]]],1); u,c=np.unique(e,axis=0,return_counts=True); rim=np.unique(u[c==1]); rim=rim[np.abs(v[rim,0])<.08]; say(name,len(v),len(f),'rim',len(rim))
    I=np.empty((len(v),4),int); W=np.empty((len(v),4))
    for i,p in enumerate(v):
        for k,(_,j,d) in enumerate(t.find_n(p,4)): I[i,k]=j; W[i,k]=1/(d+.004)
    W/=W.sum(1)[:,None]; mix=lambda a:(a[I]*(W[...,None] if a.ndim>1 else W)).sum(1); v=v+mix(move); v[rim,0]=0
    c=np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]]); n=np.stack([np.bincount(f.ravel(),np.repeat(c[:,k],3),len(v)) for k in range(3)],1); n[rim,0]=0; n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]
    np.savez(S+f'half-{name}.npz',v=v,f=f,n=n,g=mix(one).argmax(1),w=mix(D['w']),ao=mix(D['ao']),h=mix(D['h']),T=mix(D['T'])); say('saved',name)
