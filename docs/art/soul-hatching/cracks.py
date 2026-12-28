import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *
def edges():
    out = []
    for i in range(N):
        for j in range(i + 1, N):
            u, t = np.meshgrid(np.linspace(.01, .99, 260), np.linspace(0, TAU, 360, endpoint=False), indexing='ij'); u, t = u.ravel(), t.ravel()
            if not out: edges.p = EGG.at(u, t); edges.d = ((edges.p[:, None] - SEEDS[None]) ** 2).sum(-1); edges.m = np.sort(edges.d, 1)
            p, d, m = edges.p, edges.d, edges.m
            k = (np.minimum(d[:, i], d[:, j]) <= m[:, 0] + 1e-9) & (np.maximum(d[:, i], d[:, j]) <= m[:, 1] + 1e-9) & (np.abs(d[:, i] - d[:, j]) < .03)
            if k.sum() < 12: continue
            q = p[k]; c = q.mean(0); ax = np.linalg.svd(q - c, full_matrices=False)[2][0]; s = (q - c) @ ax; L = s.max() - s.min()
            if L < .12: continue
            n = max(3, int(L / .1)); b = np.linspace(s.min(), s.max(), n + 1); pts = [q[(s >= b[a]) & (s <= b[a + 1])].mean(0) for a in range(n) if ((s >= b[a]) & (s <= b[a + 1])).any()]
            out.append((i, j, np.array([q[s.argmin()]] + pts + [q[s.argmax()]])))
    return out
START = np.array([.12, -.62, 1.95]); STAGES = (.52, .85, 1.2, 1.6, 9)
def build_cracks():
    coll('cracks'); r = np.random.default_rng(3); LIGHT = mat('light', '#ffffff', emit=3); found = edges()
    whole = len(found)
    def onto(x): x = np.array(x); z = np.clip(x[2], .05, 2.36); u = np.linspace(.01, .99, 200); prof = EGG.at(u, u * 0 + math.pi / 2); R = np.interp(z, prof[::-1, 2], prof[::-1, 0]); h = math.hypot(x[0], x[1]) or 1; return np.array([x[0] / h * R, x[1] / h * R, z])
    for i, j, p in list(found):
        for q in r.uniform(.15, .85, 3 if len(p) > 6 else 2):
            k = int(q * (len(p) - 1)); a = p[k]; o = unit(a - CORE); tn = unit(p[k + 1] - p[k]); g = unit(np.cross(o, tn) * r.choice([-1, 1]) + tn * r.uniform(-.7, .7)); L = r.uniform(.16, .36); m = 5; pts = [a]
            for z in range(1, m): g = unit(g + np.cross(o, g) * r.uniform(-.5, .5)); pts.append(onto(pts[-1] + g * L / (m - 1)))
            found.append((i, j, np.array(pts)))
    for n, (i, j, p) in enumerate(found):
        nn = unit((p - np.array([0, 0, 1.1])) * np.array([1, 1, .75])); tan = unit(np.gradient(p, axis=0)); sd = np.cross(nn, tan); jag = r.uniform(-1, 1, len(p)) * .035; jag[1::2] = np.abs(jag[1::2]) + .012; jag[::2] = -np.abs(jag[::2]) - .008; jag[[0, -1]] = 0
        q = p + nn * .055 + sd * jag[:, None]; d = np.linalg.norm(p.mean(0) - START); st = next(k for k, x in enumerate(STAGES) if d < x) + 1
        w = r.uniform(.012, .024, len(p)); w[[0, -1]] = .017; w = w * (np.linspace(.75, .12, len(p)) if n >= whole else 1.15)
        m = 5; P = np.concatenate([q[k] + (q[k + 1] - q[k]) * np.linspace(0, 1, m, endpoint=False)[:, None] for k in range(len(q) - 1)] + [q[-1:]]); W = np.interp(np.linspace(0, len(q) - 1, len(P)), np.arange(len(q)), w)
        V, F = [], []; nq = unit((P - np.array([0, 0, 1.1])) * np.array([1, 1, .75])); tq = unit(np.gradient(P, axis=0)); s2 = np.cross(nq, tq)
        for k in range(len(P)): V += [P[k] - s2[k] * W[k], P[k] + nq[k] * .012, P[k] + s2[k] * W[k]]
        for k in range(len(P) - 1): F += [(3 * k, 3 * k + 1, 3 * k + 4, 3 * k + 3), (3 * k + 1, 3 * k + 2, 3 * k + 5, 3 * k + 4)]
        put(f'crack{st}_{n}', V, F, LIGHT, smooth=False)
def apart(gap, seal=0):
    for o in PARTS['egg'].objects:
        if o.name.startswith('sh'): k = int(o.name[2:].split('_')[0]); d = unit(SEEDS[k] - CORE); o.location = d * gap
        if o.name.startswith('band'): a = -math.pi / 2 + .42 + (int(o.name[4]) + .5) * (TAU - .84) / 4; o.location = np.array([math.cos(a), math.sin(a), 0]) * seal
        if o.name.startswith('seal'): s = -1 if o.name[4] == 'L' else 1; o.location = (s * seal * .5, -seal * .5, 0)
