# Shoulders that bend like shoulders: the bend is spread round the joint and the turn of the arm along the whole upper arm,
# so that a raised arm does not fold like a doll's. The body is posed here, in numbers, in place of Blender's own way.
#   k = Soft(body, arm) once in the rest pose, then k.pose() after each change of the pose
import numpy as np, scipy.sparse as sp

sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def qmul(a, b):
    aw, ax, ay, az = np.moveaxis(a, -1, 0); bw, bx, by, bz = np.moveaxis(b, -1, 0)
    return np.stack([aw * bw - ax * bx - ay * by - az * bz, aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw], -1)


conj = lambda q: q * np.array([1, -1, -1, -1.])


def turn(q, v):
    w, u = q[..., :1], q[..., 1:]
    return v + 2 * np.cross(u, np.cross(u, v) + w * v)


def part(q, t):
    """The turn q, only a share t of it."""
    q = np.where(q[..., :1] < 0, -q, q)
    a = np.arccos(np.clip(q[..., :1], -1, 1)); s = np.sin(a)
    ax = np.where(s > 1e-6, q[..., 1:] / np.maximum(s, 1e-9), 0)
    return np.concatenate([np.cos(a * t), ax * np.sin(a * t)], -1)


def dq(q, p):
    """A turn q and a shift p as a dual quaternion."""
    z = np.zeros(p.shape[:-1] + (1,))
    return np.concatenate([q, .5 * qmul(np.concatenate([z, p], -1), q)], -1)


class Soft:
    def __init__(self, body, arm, near=.105, rounds=60):
        me = body.data; self.body, self.arm = body, arm; n = len(me.vertices)
        x = np.empty(n * 3); me.vertices.foreach_get('co', x); x = x.reshape(-1, 3)
        M = np.array(arm.matrix_world.inverted() @ body.matrix_world); self.back = np.linalg.inv(M); self.x = x @ M[:3, :3].T + M[:3, 3]
        names = [g.name for g in body.vertex_groups]; W = np.zeros((n, len(names)))
        for v in me.vertices:
            for g in v.groups: W[v.index, g.group] = g.weight
        W /= np.maximum(1e-9, W.sum(1, keepdims=True)); self.names = names
        _, first, inv = np.unique(np.round(self.x * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); m = len(first)
        e = np.empty(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', e); e = inv[e.reshape(-1, 2)]; e = e[e[:, 0] != e[:, 1]]
        A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(m, m)).tocsr(); A.data[:] = 1
        L = sp.diags(1 / np.maximum(1, np.asarray(A.sum(1)).ravel())) @ A; w = W[first]; p = self.x[first]; soft = np.zeros(m); self.arms = []
        R = {b.name: b for b in arm.data.bones}; self.rest = {k: np.array(b.matrix_local) for k, b in R.items()}
        for side in ('Left', 'Right'):
            b = R['mixamorig' + side + 'Arm']; j, t = np.array(b.head_local), np.array(b.tail_local); ax = t - j; long = np.linalg.norm(ax); ax = ax / long
            soft = np.maximum(soft, 1 - sm(near * .45, near * 1.35, np.linalg.norm(p - j, axis=1)))
            s = (self.x - j) @ ax / long; self.arms.append(('mixamorig' + side, names.index('mixamorig' + side + 'Arm'), j, ax, sm(-.05, .92, s)))
        for _ in range(rounds): w = w + soft[:, None] * .8 * (L @ w - w)
        self.W = (w / w.sum(1, keepdims=True))[inv]; print('points', n, 'one by one', m, 'soft', int((soft > 0).sum()), 'arm', round(long, 3))

    def pose(self):
        from mathutils import Matrix
        P = self.arm.pose.bones; Q, T = [], []
        for k in self.names:
            D = P[k].matrix @ P[k].bone.matrix_local.inverted(); q = D.to_quaternion(); Q.append([q.w, q.x, q.y, q.z]); T.append(list(D.to_translation()))
        Q, T = np.array(Q), np.array(T); n = len(self.x); all_ = dq(Q, T); lead = all_[self.W.argmax(1)][:, :4]; out = np.zeros((n, 8))
        for i, k in enumerate(self.names):
            w = self.W[:, i]; on = np.flatnonzero(w > 1e-5)
            if not len(on): continue
            d = np.repeat(all_[i][None], len(on), 0)
            for pre, at, j, ax, tau in self.arms:
                if at != i: continue
                # the arm against its shoulder blade: which way it points (swing), and how far it is turned round itself (twist)
                s = self.names.index(pre + 'Shoulder'); rel = qmul(conj(Q[s]), Q[i]); tw = np.array([rel[0], *(ax * (rel[1:] @ ax))]); tw = tw / np.linalg.norm(tw)
                if tw[0] < 0: tw = -tw
                swing = qmul(rel, conj(tw)); print(k, 'turned round itself', round(np.degrees(2 * np.arccos(min(1, tw[0])))))
                q = qmul(Q[s], qmul(swing, part(np.repeat(tw[None], len(on), 0), tau[on, None]))); pj = turn(Q[i], j) + T[i]
                d = dq(q, pj - turn(q, j))
            sign = np.where((d[:, :4] * lead[on]).sum(1) < 0, -1., 1.); out[on] += (w[on] * sign)[:, None] * d
        z = np.linalg.norm(out[:, :4], axis=1, keepdims=True); r, u = out[:, :4] / z, out[:, 4:] / z
        y = turn(r, self.x) + 2 * qmul(u, conj(r))[:, 1:]; y = y @ self.back[:3, :3].T + self.back[:3, 3]
        self.body.data.vertices.foreach_set('co', y.astype(np.float32).ravel()); self.body.data.update()
