"""Both bodies as plain numbers, in the app's own space: decimetres, x to the side, y to the back, z up."""
import numpy as np, json, struct
W = __import__('os').environ.get('HER', '.') + '/'  # the folder with the models
def glb(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bin_ = b[20 + n + 8:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or 0; sz = np.dtype(t).itemsize * k
        if st and st != sz: return np.lib.stride_tricks.as_strided(np.frombuffer(bin_, 'u1', offset=o), (a['count'], sz), (st, 1)).copy().view(t).reshape(-1, k)
        return np.frombuffer(bin_, t, a['count'] * k, o).reshape(-1, k)
    pr = j['meshes'][0]['primitives'][0]; at = pr['attributes']; return acc(at['POSITION']).astype(float), acc(pr['indices']).reshape(-1, 3).astype(int), {k: acc(v) for k, v in at.items()}
def man(name='skin'):
    r = np.frombuffer(open(W + name + '.pts', 'rb').read(), np.int16).reshape(-1, 10); u = r.view(np.uint8).reshape(-1, 20); f = np.frombuffer(open(W + name + '.tri', 'rb').read(), np.uint32).reshape(-1, 3).astype(int)
    return dict(v=r[:, :3] / 1500., n=r[:, 4:7] / 32767., g=u[:, 6].astype(int), e=u[:, 7].astype(int), ao=u[:, 14].astype(int), fu=u[:, 15].astype(int), fib=r[:, 8] / 1000., lon=r[:, 9] / 100., f=f, raw=u)
def woman(p=W + 'woman-re.glb'):
    v, f, a = glb(p); return np.c_[v[:, 2], -v[:, 0], v[:, 1]] * 10, f[:, ::-1], a   # her z is to her right; which side does not matter, both halves are made alike
