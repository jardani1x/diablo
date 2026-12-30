"""Pieces that several people wear. Each takes a Fit and returns garments; nothing here belongs to one character."""

from wear import *


def top(f, m, y, slope=0):
    return y + slope * m.v[:, 2] - m.v[:, 1]


def neckhole(f, m, r=0.075, dz=0.0, dy=0.0, drop=0):
    """Positive outside the hole a neck comes through; drop lets it dip at the front."""
    q = f.q
    c = f.P['neck'] + np.array([0, 0.0 + dy, 0.012 + dz]) * q
    ax = unit(np.array([0, 1, 0.28]))
    d = m.v - c
    h = d @ ax
    rad = np.linalg.norm(d - h[:, None] * ax, axis=1)
    front = ss(0, 0.06 * q, m.v[:, 2] - c[2])
    return np.where(h > -0.07 * q - drop * q * front, rad - r * q, FAR)


def wrinkles(a=0.004, sq=9, seed=0):
    return lambda m: a * noise3(m.v * [1, 2.2, 1], sq, seed) * ss(0, 0.03, m.at['cut'])


# ---------------------------------------------------------------- cloth and hide
def breeches(f, mat='cloth', hi=0.07, to=1.8, off=0.011, a=0.006, **kw):
    y = f.h.hipY + hi * f.q

    def d(m):
        e = top(f, m, y)
        [
            e.__setitem__(
                slice(None),
                np.where(
                    m.v[:, 0] * x > 0, np.minimum(e, np.where(f.isleg(m, S) > 0.4, -f.limb(m.v, 'leg', S, to), FAR)), e
                ),
            )
            for S, x in (('L', 1), ('R', -1))
        ]
        return np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.3, -FAR, e)

    return f.shell(d, mat, off, 0.004, 3, bend=wrinkles(a, 11), **kw)


def tunic(f, mat='linen', lo=-0.05, sleeve=None, off=0.009, r=0.08, drop=0, a=0.004, it=2, neck=True, full=True, **kw):
    y = f.h.hipY + lo * f.q

    def d(m):
        e = m.v[:, 1] - y
        e = (
            np.minimum(e, neckhole(f, m, r, drop=drop))
            if neck
            else np.minimum(e, f.P['neck'][1] + 0.03 * f.q - m.v[:, 1])
        )
        for S, x in (('L', 1), ('R', -1)):
            arm = f.isarm(m, S) > 0.3
            e = np.where(
                (m.v[:, 0] * x > 0.08 * f.q) & ((m.v[:, 1] > f.h.hipY + 0.25 * f.q) | arm),
                np.minimum(
                    np.where(arm, FAR, e),
                    -f.limb(m.v, 'arm', S, sleeve or 0) + (0.6 * f.q * ss(0.75, 0.30, f.isarm(m, S)) if full else 0),
                ),
                e,
            )
        return e

    return f.shell(d, mat, off, 0.004, it, bend=wrinkles(a, 10, 2), **kw)


def sleeve(f, S, mat, a=0.1, b=1.8, off=0.012, flare=0, wr=0.005, it=4, **kw):
    return f.shell(
        lambda m: f.arm(m, S, a, b),
        mat,
        lambda m: off + flare * ss(a, b, a + f.arm(m, S, a, 9) / (0.27 * f.q)),
        0.004,
        it,
        bend=wrinkles(wr, 14, 5),
        **kw,
    )


def sleeve_wide(f, S, mat, a=0.3, b=1.85, r0=0.066, r1=0.14, drop=0.12, nu=30, nv=16, **kw):
    """A hanging sleeve: tight at the shoulder, a bell at the wrist whose under-side falls."""
    q = f.q
    P = []
    for v in np.linspace(0, 1, nv):
        t = lerp(a, b, v)
        i = min(1, int(t))
        J = [f.P['arm' + S], f.P['fore' + S], f.P['hand' + S]]
        c = lerp(J[i], J[i + 1], t - i)
        ax = unit(J[2] - J[0])
        up = unit(np.array([0, 1.0, 0]) - ax * ax[1])
        sd = np.cross(ax, up)
        r = lerp(r0, r1, v**2.0) * q
        row = []
        for u in np.linspace(0, 2 * np.pi, nu + 1):
            k = max(0, -np.cos(u))
            fold = 1 + 0.05 * np.sin(u * 7 + v * 3) * v
            row.append(
                c
                + up * np.cos(u) * r * 0.62 * fold
                + sd * np.sin(u) * r * 0.62 * fold
                - np.array([0, 1, 0]) * k * drop * q * v**2.2
                - up * 0
                + ax * 0.02 * k * v
            )
        P.append(row)
    m = grid(P, True, S == 'L')
    m = twosided(m, 0.005)
    m.at['edge'] = np.minimum(m.at['edge'], 0.5)
    weigh(m, f.suit)
    x = np.clip((m.v - f.P['fore' + S]) @ unit(f.P['hand' + S] - f.P['fore' + S]) / (0.26 * q), 0, 1)
    W = np.zeros_like(m.w)
    W[:, IDX['arm' + S]] = 1 - ss(0, 0.35, x + 0.15)
    W[:, IDX['fore' + S]] = ss(0, 0.35, x + 0.15)
    m.w = W.astype(np.float32)
    return dress(m, mat, **kw)


def boots(f, S, mat='leather', t0=1.3, off=0.013, cuff=None, straps=2, strap=None, metal='iron', sole='1a1310', **kw):
    fy = 0.03 * f.q

    def o(m):
        return off + 0.006 * ss(fy * 1.6, 0, m.v[:, 1])

    m = f.shell(
        lambda m: f.leg(m, S, t0, 9),
        mat,
        o,
        0.005,
        5,
        bend=lambda m: 0.003 * noise3(m.v * [1, 2.6, 1], 16, 3) * ss(0.06, 0.12, m.v[:, 1]),
        **kw,
    )
    foot = m.v[:, 1] < 0.05 * f.q
    m.v[:, 1] = np.where(m.v[:, 1] < 0.012, 0.004, m.v[:, 1])
    r = [m]
    del foot
    out = f.P['foot' + S]
    ax = lambda t: (lerp(f.P['shin' + S], f.P['foot' + S], t - 1), unit(f.P['shin' + S] - f.P['foot' + S]))
    if cuff:
        p, a = ax(t0 + 0.05)
        r.append(
            f.ring(
                [m],
                p,
                a,
                0.07 * f.q,
                cuff[0],
                0.004,
                0.006,
                28,
                0.2,
                flare=0.012,
                wr=0,
                **(cuff[1] if len(cuff) > 1 else {}),
            )
        )
    for i in range(straps):
        p, a = ax(lerp(t0 + 0.22, 1.9, (i + 0.5) / straps))
        b = f.ring([m], p, a, 0.024 * f.q, strap or mat, 0.003, 0.004, 28, 0.2)
        r.append(b)
        q, F = f.on(b, 0.5 * (1 if S == 'L' else -1), 0.003)
        r += buckle(q, F, 0.03 * f.q, 0.032 * f.q, metal)
    sm = m.copy()
    d = 0.02 * f.q - sm.v[:, 1]
    sm.v = sm.v + sm.normals() * [0.006, 0, 0.006]
    r.append(dress(edge(sm.cut(d)), 'leather', col=sole, wear=0.2, rough=0.8))
    return r


def sabaton(f, S, mat='steel', n=5, **kw):
    """Lames over the foot, on top of a boot."""
    q = f.q
    a = f.P['foot' + S]
    z1 = f.skin.v[f.isleg(f.skin, S) > 0.9][:, 2].max() + 0.01

    def bend(m):
        t = (m.v[:, 2] - a[2]) / (z1 - a[2]) * n
        return 0.005 * (1 - (t % 1)) * ss(0, 0.5, t)

    return f.shell(
        lambda m: np.minimum(np.minimum(f.leg(m, S, 1.80, 9), m.v[:, 2] - a[2] + 0.055 * q), m.v[:, 1] - 0.022 * q),
        mat,
        0.026,
        0.004,
        5,
        bend=bend,
        **kw,
    )


def gloves(f, S, mat='leather', t0=1.86, off=0.0028, **kw):
    m = f.skin.copy()
    push(m, off)
    m = m.cut(f.arm(m, S, t0, 9))
    return dress(edge(m), mat, sws=0.2, **kw)


def wraps(f, S, mat='linen', a=1.15, b=1.9, off=0.006, **kw):
    return f.shell(
        lambda m: f.arm(m, S, a, b),
        mat,
        off,
        0.003,
        2,
        bend=lambda m: (
            0.003
            * np.abs(
                np.sin(
                    f.limb(m.v, 'arm', S, 1) * 95
                    + 1.5 * np.arctan2(m.v[:, 2] - f.P['fore' + S][2], m.v[:, 1] - f.P['fore' + S][1])
                )
            )
        ),
        **kw,
    )


# ---------------------------------------------------------------- plate
def cuirass(
    f, mat='steel', lo=0.1, off=0.02, it=16, keel=0.012, arm=0.02, r=0.095, drop=0.02, abs_=0, waist=0, extra=None, **kw
):
    q = f.q
    y = f.h.hipY + lo * q
    c = f.P['chest']

    def d(m):
        return np.minimum(
            np.minimum(m.v[:, 1] - y - 0.05 * q * np.abs(m.v[:, 0]) / 0.15, f.noarms(m, arm)),
            neckhole(f, m, r, drop=drop),
        )

    def bend(m):
        x, h, z = m.v[:, 0] / q, (m.v[:, 1] - c[1]) / q, m.v[:, 2]
        front = ss(0, 0.05, z - c[2])
        b = (
            keel * np.exp(-((x / 0.028) ** 2)) * front * ss(-0.3, 0.1, h)
            + 0.004 * np.exp(-(((h + 0.02 - 0.5 * np.abs(x)) / 0.012) ** 2)) * front
        )
        if abs_:
            b = b + abs_ * front * (
                np.exp(-(((x) / 0.009) ** 2)) * -1
                - np.exp(-((((h + 0.1) % 0.062 - 0.031) / 0.007) ** 2)) * (np.abs(x) < 0.08) * (h < -0.02)
            )
        return b + (extra(m, x, h, front) if extra else 0)

    return f.shell(d, mat, off, 0.006, it, bend=bend, **kw)


def gauntlet(f, S, mat='steel', **kw):
    """Plates on the back of the hand and the knuckles."""
    x = 1 if S == 'L' else -1
    w0, k = f.P['hand' + S], f.P['knuck' + S]
    ax = unit(k - w0)
    q = f.q
    up = unit(np.array([x * 0.55, 0.8, 0]) - ax * ax.dot(np.array([x * 0.55, 0.8, 0])))
    sd = np.cross(ax, up)
    r = []
    for a, b, w, h in ((-0.25, 0.5, 0.040, 0.026), (0.42, 0.98, 0.044, 0.027), (0.92, 1.22, 0.043, 0.024)):
        r.append(
            bone(
                plate(
                    lambda u, v, a=a, b=b, w=w, h=h: (
                        w0
                        + ax * np.linalg.norm(k - w0) * lerp(a, b, v)
                        + (sd * np.sin((u - 0.5) * 2.7) * w + up * (np.cos((u - 0.5) * 2.7) * h + 0.004 * v)) * q
                    ),
                    12,
                    4,
                    mat,
                    0.004,
                    x > 0,
                    **kw,
                ),
                **{'hand' + S: 1},
            )
        )
    return r


def bracer(f, S, mat='steel', a=1.1, b=1.86, off=0.015, it=8, ridge=0.006, **kw):
    def bend(m):
        p = f.P['fore' + S]
        ax = unit(f.P['hand' + S] - p)
        o = unit(np.cross(ax, [0, 0, 1.0])) * (1 if S == 'L' else 1)
        r = m.v - p
        r = r - (r @ ax)[:, None] * ax
        r /= np.linalg.norm(r, axis=1, keepdims=True)
        o = o * np.sign(o[1] or 1)
        return ridge * ss(0.9, 1, r @ o)

    return f.shell(
        lambda m: f.arm(m, S, a, b),
        mat,
        lambda m: off + 0.010 * ss(0.05 * f.q, 0, f.arm(m, S, a, 9)),
        0.005,
        it,
        bend=bend,
        **kw,
    )


def greave(f, S, mat='steel', a=1.1, b=1.88, off=0.024, it=14, ridge=0.012, wrap=-0.015, **kw):
    def d(m):
        p, k = f.P['shin' + S], f.P['foot' + S]
        t = np.clip((m.v - p) @ unit(k - p) / np.linalg.norm(k - p), 0, 1)
        c = p + (k - p) * t[:, None]
        return np.minimum(f.leg(m, S, a, b), m.v[:, 2] - c[:, 2] - wrap * f.q)

    return f.shell(
        d,
        mat,
        off,
        0.005,
        it,
        bend=lambda m: (
            ridge
            * np.exp(-(((m.v[:, 0] - lerp(f.P['shin' + S], f.P['foot' + S], 0.4)[0]) / (0.016 * f.q)) ** 2))
            * (m.v[:, 2] > f.P['shin' + S][2])
        ),
        **kw,
    )


def cop(f, S, mat='steel', kind='shin', r=0.07, off=0.045, fan=True, **kw):
    """The cap on a knee or an elbow."""
    x = 1 if S == 'L' else -1
    c = f.P[kind + S]
    fw = np.array([0, 0.12, 1.0]) if kind == 'shin' else np.array([x * 0.35, 0.5, -0.8])
    z = unit(fw)
    u = unit(np.array([0, 1.0, 0]) - z * z[1]) if kind == 'shin' else unit(np.cross(z, unit(f.P['hand' + S] - c)))
    X = np.cross(u, z)
    F = np.stack([X, u, z], 1)
    q = f.q
    r_ = [
        bone(
            plate(
                lambda a, b: (
                    c
                    + F
                    @ (
                        np.array(
                            [
                                np.sin(a * 2 * np.pi) * r * 0.86 * b,
                                np.cos(a * 2 * np.pi) * r * b,
                                off
                                + r * 0.62 * np.sqrt(max(0, 1 - b * b * 0.92))
                                - 0.02
                                + 0.012 * max(0, 1 - abs(np.sin(a * 2 * np.pi)) * 3) * b,
                            ]
                        )
                        * q
                    )
                ),
                24,
                7,
                mat,
                0.005,
                True,
                True,
                **kw,
            ),
            **({'thigh' + S: 0.35, 'shin' + S: 0.65} if kind == 'shin' else {'arm' + S: 0.4, 'fore' + S: 0.6}),
        )
    ]
    if fan:
        a0 = c + F @ (np.array([x * r * 0.78 if kind == 'shin' else 0, 0, off * 0.72]) * q)
        r_.append(
            bone(
                plate(
                    lambda a, b: (
                        a0
                        + F
                        @ (
                            np.array(
                                [
                                    x * b * 0.045 * (1 if kind == 'shin' else 0.2),
                                    np.sin((a - 0.5) * 2.6) * (0.03 + 0.035 * b),
                                    -b * 0.03 + np.cos((a - 0.5) * 2.6) * 0.006,
                                ]
                            )
                            * q
                        )
                    ),
                    12,
                    5,
                    mat,
                    0.004,
                    x < 0,
                    **kw,
                ),
                **{('shin' if kind == 'shin' else 'fore') + S: 1},
            )
        )
    return r_


def pauldron(
    f,
    S,
    mat='steel',
    n=3,
    r=0.1,
    out=0.03,
    up=0.015,
    rows=5,
    wide=2.35,
    flare=0.018,
    crest=0,
    len_=0.052,
    top_=True,
    **kw,
):
    """Overlapping bands over the shoulder, each riding on the one below."""
    x = 1 if S == 'L' else -1
    q = f.q
    c = f.P['arm' + S] + np.array([-x * 0.012, up, -0.004]) * q
    ax = unit(unit(f.P['fore' + S] - f.P['arm' + S]) * 0.8 + np.array([x * 0.35, -0.1, 0]))
    o = unit(np.array([x * 0.75, 1.0, 0.0]) - ax * ax.dot(np.array([x * 0.75, 1.0, 0])))
    fw = np.cross(ax, o) * x
    fw = fw if fw[2] > 0 else -fw
    R = (r + out) * q
    ms = []

    def band(s0, s1, r0, r1, a, k):
        def fn(u, v):
            t = (u - 0.5) * a
            rr = lerp(r0, r1, v**0.7) + flare * q * v**4
            ed = 0.012 * q * (2 * abs(u - 0.5)) ** 3
            bump = crest * q * max(0, 1 - abs(u - 0.5) * 14) * v
            return c + ax * (lerp(s0, s1, v) - ed) + (o * np.cos(t) + fw * np.sin(t) * 1.12) * (rr + bump)

        return plate(fn, 26, rows, mat, 0.006, x > 0, **kw)

    if top_:

        def dome(u, v):
            t = (u - 0.5) * wide * 1.02
            b = (v * 0.98 + 0.02) * np.pi / 2
            return (
                c
                + ax * (0.028 * q - np.cos(b) * R * 0.92)
                + (o * np.cos(t) + fw * np.sin(t) * 1.12)
                * (R * np.sin(b) * 1.02 + crest * q * max(0, 1 - abs(u - 0.5) * 14) * v)
            )

        ms.append(plate(dome, 26, 9, mat, 0.006, x > 0, **kw))
    for i in range(n):
        s0 = 0.016 * q + i * len_ * q * 0.8
        ms.append(band(s0, s0 + len_ * q, R * (0.985 - 0.035 * i), R * (1.0 - 0.045 * i), wide * (1 - 0.07 * i), i))
    for i, m in enumerate(ms):
        bone(m, **({'clav' + S: 0.55, 'arm' + S: 0.45} if i == 0 and top_ else {'arm' + S: 0.78, 'clav' + S: 0.22}))
    f.last = dict(c=c, ax=ax, o=o, fw=fw, R=R)
    return ms


def gorget(f, mat='steel', r=0.075, h=0.05, flare=0.03, y=-0.012, open_=0, n=40, **kw):
    q = f.q
    c = f.P['neck'] + np.array([0, y, 0.006]) * q
    T = unit(np.array([0, 1, 0.3]))
    X = np.array([1.0, 0, 0])
    Z = np.cross(X, T)

    def fn(u, v):
        a = u * 2 * np.pi
        rr = (r + flare * v**1.8) * q
        return (
            c
            + T * (1 - v) * h * q
            + (X * np.sin(a) * rr + Z * np.cos(a) * rr * 1.0)
            + np.array([0, -v * v * 0.02 * q, 0])
        )

    return bone(plate(fn, n, 6, mat, 0.005, True, True, **kw), chest=0.8, neck=0.2)


def faulds(f, over, mat='steel', y=0.06, n=3, h=0.045, grow=0.012, skirt=1, **kw):
    q = f.q
    r = []
    T = bvh(*over)
    for i in range(n):
        m = f.ring(
            T,
            [0, f.h.hipY + (y - i * h * 0.82) * q, f.P['hips'][2]],
            [0, 1, 0],
            h * q,
            mat,
            0.012 + i * grow,
            0.005,
            44,
            0.4,
            4,
            flare=0.012,
            **kw,
        )
        r.append(skirtw(f.h, m, 0.5 * skirt))
    return r


def tassets(
    f,
    over,
    mat='leather',
    y=0.03,
    n=12,
    rows=1,
    w=0.052,
    L=0.2,
    tilt=0.12,
    stagger=0.5,
    out=0.012,
    tip='point',
    arc=None,
    trim=None,
    gap=0,
    **kw,
):
    """Straps or plates hanging round the hips."""
    q = f.q
    r = []
    T = bvh(*over)
    c = np.array([0, f.h.hipY + y * q, f.P['hips'][2]])
    for k in range(rows):
        for i in range(n):
            a = 2 * np.pi * (i + stagger * (k % 2)) / n
            if gap and abs((a + np.pi) % (2 * np.pi) - np.pi) < gap:
                continue
            d = np.array([np.sin(a), 0, np.cos(a)])
            t = np.array([np.cos(a), 0, -np.sin(a)])
            hit = T.ray_cast(Vector(c + d * 0.45), Vector(-d), 0.45)
            R = 0.45 - hit[3] if hit[0] is not None else 0.17 * q
            R += out + (rows - 1 - k) * 0.009

            def fn(u, v, a=a):
                s = (u - 0.5) * 2
                e = 1 - (0.42 * max(0, (v - 0.8) / 0.2) ** 1.5 if tip == 'point' else 0)
                return (
                    c
                    + d * (R + tilt * L * q * v + 0.03 * q * v * v - 0.010 * s * s)
                    + t * s * w * q * 0.5 * e * (1 + 0.1 * v)
                    + np.array([0, -v * L * q * (1 - (0.1 * abs(s) ** 2 if tip == 'point' else 0)), 0])
                )

            r.append(skirtw(f.h, plate(fn, 6, 9, mat, 0.005, True, trim=trim, **kw), 0.85))
    return r


def belt(f, over, mat='leather', y=0.075, w=0.05, out=0.006, tilt=0, clasp='brass', cw=0.06, roll=0, **kw):
    ax = unit(np.array([tilt, 1, roll]))
    b = f.ring(over, [0, f.h.hipY + y * f.q, f.P['hips'][2]], ax, w * f.q, mat, out, 0.006, 56, 0.4, 3, **kw)
    r = [b]
    if clasp:
        p, F = f.on(b, 0, 0.004)
        r += [f.like(m, 'hips') for m in buckle(p, F, cw * f.q, w * 1.15 * f.q, clasp)]
    return r


def baldric(f, over, mat='leather', w=0.045, side=1, out=0.004, y=0.02, clasp=None, tilt=0.95, **kw):
    """A strap over one shoulder and under the other arm. side: +1 over the left shoulder."""
    c = f.P['chest'] + np.array([0, y, 0.0]) * f.q
    b = f.ring(
        over, c, unit(np.array([-side * 1.0, 1.0 / max(0.1, tilt), 0])), w * f.q, mat, out, 0.005, 64, 0.42, 3, **kw
    )
    r = [b]
    if clasp:
        p, F = f.on(b, 0.15 * side, 0.003)
        r += [f.like(m, 'chest') for m in buckle(p, F, 0.045 * f.q, w * 1.1 * f.q, clasp)]
    return r


def tabard(
    f, solid, mat='cloth', w=0.17, y=0.07, L=0.55, back=False, nu=11, nv=22, full=1.18, out=0.02, taper=0.1, **kw
):
    q = f.q
    z = -1 if back else 1
    T = bvh(*solid)
    top_ = np.array([0, f.h.hipY + y * q, f.P['hips'][2]])
    P = []
    far = np.zeros(nu)
    for v in np.linspace(0, 1, nv):
        row = []
        y_ = top_[1] - v * L * q
        hz = []
        for u in np.linspace(-1, 1, nu):
            h = T.ray_cast(Vector((u * w * q * (1 + taper * v), y_, z * 0.6)), Vector((0, 0, -z)), 0.6)
            hz.append(h[0][2] * z if h[0] is not None else 0.02)
        hz = np.array(hz)
        far = np.maximum(far, np.maximum(hz, np.convolve(np.pad(hz, 2, 'edge'), np.ones(5) / 5, 'valid')))
        for k_, u in enumerate(np.linspace(-1, 1, nu)):
            row.append([u * w * q * (1 + taper * v), y_, z * (lerp(far[k_], far.max(), 0.5 * min(1, v * 4)) + out)])
        P.append(row)
    m = grid(P, False, not back)
    pin = (m.uv[:, 1] < 1e-6).astype(float)
    m = drape(m, pin, solid, full=full, gap=0.012, seed=3 + back, field='back' if back else 'front')
    return dress(skirtw(f.h, twosided(m), 0.95), mat, **kw)


def twosided(m, t=0.004):
    """Cloth seen from both sides."""
    n = m.normals()
    b = m.copy()
    b.v = m.v - n * t
    b.f = b.f[:, ::-1]
    r = Mesh.join([m, b])
    r.mat = m.mat
    return r


def skirt(
    f,
    solid,
    mat='cloth',
    y0=0.06,
    y1=0.12,
    r0=0.03,
    flare=0.18,
    full=1.2,
    nu=72,
    nv=26,
    open_=0,
    steps=70,
    seed=4,
    rag=0,
    both=True,
    bend=0.25,
    sway=0.8,
    ov=1.15,
    **kw,
):
    """Cloth from the waist to the hem; open_ > 0 leaves it slit at the front by that angle."""
    q = f.q
    T = bvh(*solid)
    Y0 = f.h.hipY + y0 * q
    c = np.array([0, Y0, f.P['hips'][2]])
    A = np.linspace(open_, 2 * np.pi - open_, nu + 1)
    R = []
    for a in A:
        d = np.array([np.sin(a), 0, np.cos(a)])
        h = T.ray_cast(Vector(c + d * 0.42), Vector(-d), 0.42)
        R.append((0.42 - h[3] if h[0] is not None else 0.16) + r0)
    R = np.array(R)
    g = np.random.default_rng(seed)
    hem = 1 - rag * g.random(nu + 1)
    if rag:
        hem = np.convolve(np.pad(hem, 1, 'wrap'), [0.25, 0.5, 0.25], 'valid')
    if not open_:
        hem[-1] = hem[0]
    P = [
        [
            c
            + np.array(
                [np.sin(a) * (r + flare * v) * lerp(1, ov, v), -(Y0 - y1 * q) * v * hh, np.cos(a) * (r + flare * v)]
            )
            for a, r, hh in zip(A, R, hem)
        ]
        for v in np.linspace(0, 1, nv)
    ]
    m = grid(P, not open_, True)
    pin = (m.uv[:, 1] < 1e-6).astype(float)
    m = drape(m, pin, solid, steps, full, 0.012, bend, seed, field=('round', c))
    return dress(skirtw(f.h, twosided(m) if both else m, sway), mat, **kw)


def cloak(
    f,
    solid,
    mat='cloth',
    w=0.19,
    L=1.15,
    spread=0.3,
    nu=34,
    nv=30,
    full=1.25,
    rag=0.05,
    seed=5,
    wrap=0.5,
    y=0.0,
    back=0.045,
    **kw,
):
    """Hangs from the shoulders on its own three bones."""
    q = f.q
    T = bvh(*solid)
    sh = f.P['neck'] + np.array([0, -0.045 + y, 0]) * q
    g = np.random.default_rng(seed)
    P = []
    hem = 1 - rag * np.convolve(np.pad(g.random(nu), 1, 'edge'), [0.25, 0.5, 0.25], 'valid')
    for v in np.linspace(0, 1, nv):
        row = []
        for j, u in enumerate(np.linspace(-1, 1, nu)):
            x = u * w * q
            o = Vector((x, sh[1] + 0.4, 0))
            a = u * 1.25
            px = np.sin(a) * w * q / np.sin(1.25)
            pz = sh[2] - np.cos(a) * 0.10 * q - back * q + wrap * 0.03 * abs(u) ** 2 * q
            h = T.ray_cast(Vector((px, sh[1] + 0.3, pz)), Vector((0, -1, 0)), 0.6)
            Y = (h[0][1] if h[0] is not None else sh[1]) + 0.012
            Y = max(Y, sh[1] - 0.03 * q)
            row.append([px * (1 + spread * v), Y - v * L * q * hem[j], pz - (0.05 + 0.1 * v) * q * v**0.5])
            del o, x
        P.append(row)
    m = grid(P, False, False)
    pin = (m.uv[:, 1] < 1e-6).astype(float)
    m = drape(m, pin, solid, 80, full, 0.034, 0.3, seed, field='back')
    y1, y2, y3 = (f.P[f'cape{i}'][1] for i in (1, 2, 3))
    m = twosided(m)
    h = m.v[:, 1]
    W = np.zeros((len(h), len(BONES)), np.float32)
    t = np.clip((y1 - h) / (y1 - y2), 0, 1)
    t2 = np.clip((y2 - h) / (y2 - y3), 0, 1)
    up = h > y2
    W[:, IDX['chest']] = np.where(up, (1 - t) * 0.6, 0)
    W[:, IDX['cape1']] = np.where(up, 0.4 + 0.1 * t, 0.5 * (1 - t2))
    W[:, IDX['cape2']] = np.where(up, t * 0.5, 0.5)
    W[:, IDX['cape3']] = np.where(up, 0, 0.5 * t2)
    W /= W.sum(1, keepdims=True)
    m.w = W
    return dress(m, mat, **kw)


def mantle(f, mat='fur', n=260, L=0.085, y=-0.05, w=0.16, seed=2, off=0.03, col=None, **kw):
    """A fur over the shoulders."""
    q = f.q

    def d(m):
        c = f.P['neck']
        e = m.v[:, 1] - (c[1] + (y - 0.075) * q) + 0.25 * np.abs(m.v[:, 0]) * 0
        e = np.minimum(e, neckhole(f, m, 0.062))
        [
            e.__setitem__(slice(None), np.where(m.v[:, 0] * x > 0.1 * q, np.minimum(e, -f.limb(m.v, 'arm', S, w)), e))
            for S, x in (('L', 1), ('R', -1))
        ]
        return e

    b = f.shell(d, mat, off, 0.006, 10, **{**kw, 'tip': None})
    t = tufts(
        b,
        n,
        L * q,
        0.016 * q,
        mat,
        seed,
        0.9,
        lambda p: (
            np.array([np.sign(p[0]) * 0.35 * min(1, abs(p[0]) / 0.08), -0.5, 0.55 * np.sign(p[2] - f.P['neck'][2])])
            * 0.9
        ),
        0.3,
        0.1,
        lift=0.55,
        **kw,
    )
    return [b, t]


# ---------------------------------------------------------------- heads
def head(f, skin, tone=(1, 1, 1), eye='brown', brow='eyebrow010', browc='2a1c12', neck=-0.09, lash=True, **kw):
    h = f.h
    y = f.P['neck'][1] + neck * f.q
    r = [
        f.bare(
            lambda m: np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.02, -FAR, m.v[:, 1] - y),
            img='skins/textures/' + skin,
            tone=tone,
            **kw,
        )
    ]
    e = h.proxy('eyes/low-poly')
    r.append(dress(e, 'eye', img=f'eyes/materials/{eye}_eye.png'))
    b = h.proxy('eyebrows/' + brow)
    r.append(dress(b, 'card', img=f'eyebrows/{brow}/{brow}.png', col=browc, light=1.6))
    return r


def hair(f, name, col, tip=None, light=2.2, grow=0, **kw):
    m = f.h.proxy('hair/' + name)
    push(m, grow) if grow else None
    img = {'afro01': 'afro_diffuse'}.get(name, name + '_diffuse')
    return dress(m, 'card', img=f'hair/{name}/{img}.png', col=col, tip=tip or col, light=light, **kw)


def beard(f, col, tip, n=170, L=0.05, lo=0.0, full=1, seed=3, moustache=True, **kw):
    """Grown on the jaw: locks that start at the skin and hang."""
    h = f.h
    q = f.q
    mouth = h.J('oris05____head') if 'oris05____head' in h.rig['joints'] else f.P['head']
    chin = h.J('jaw____tail')
    m = f.skin.copy()
    v = m.v
    z0 = mouth[2]
    hw = 0.062 * q
    dy = v[:, 1] - mouth[1]
    side = np.abs(v[:, 0]) / hw
    e = np.minimum(
        np.minimum(-0.006 * q + 0.055 * q * ss(0.45, 1.1, side) * full - dy, dy + (0.085 + lo) * q),
        np.minimum(v[:, 2] - (f.P['head'][2] + 0.012 * q), (1.25 - side) * hw),
    )
    e = np.where(m.w[:, IDX['head']] > 0.6, e, -FAR)
    j = m.copy().cut(e)
    r = [
        tufts(
            j,
            n,
            L * q,
            0.008 * q,
            'hair',
            seed,
            1.0,
            lambda p: np.array([p[0] * 2.5, -0.75, 0.25]),
            0.16,
            0.12,
            lift=0.35,
            segs=3,
            col=col,
            tip=tip,
            **kw,
        )
    ]
    if moustache:
        g = np.minimum(np.minimum(dy - 0.006 * q, 0.021 * q - dy), (0.62 - side) * hw)
        g = np.where((m.w[:, IDX['head']] > 0.6) & (v[:, 2] > z0 - 0.03 * q), g, -FAR)
        r.append(
            tufts(
                m.copy().cut(g),
                max(20, n // 4),
                0.038 * q,
                0.0065 * q,
                'hair',
                seed + 1,
                0.9,
                lambda p: np.array([np.sign(p[0]) * 0.9, -0.55, 0.1]),
                0.12,
                0.1,
                lift=0.3,
                segs=3,
                col=col,
                tip=tip,
            )
        )
    return r


def stubble(f, skin, col='120b08', amt=0.85, hi=1.0, lo=0.0, scalp=0):
    """Close-cropped beard, painted on the skin where it grows. skin: the piece from head()."""
    h = f.h
    q = f.q
    mouth = h.J('oris05____head')
    v = skin.v
    dy = (v[:, 1] - mouth[1]) / q
    sd = np.abs(v[:, 0]) / (0.062 * q)
    z = v[:, 2] - f.P['head'][2]
    lip = np.exp(-(((v[:, 0] / q) / 0.024) ** 2 + ((dy + 0.001) / 0.0095) ** 2))
    top_ = 0.021 + 0.05 * ss(0.6, 1.15, sd) * hi
    b = (
        ss(0.006, -0.004, dy - top_)
        * ss(-0.095 - lo, -0.07 - lo, dy)
        * ss(-0.005, 0.02, z)
        * (1 - 0.55 * ss(0.45, 0.2, sd) * ss(0.006, 0.016, dy) * 0)
        * (1 - np.clip(lip * 1.6, 0, 1))
    )
    nose = ss(0.016, 0.022, dy) * ss(0.4, 0.25, sd)
    b = b * (1 - nose)
    hollow = ss(0.35, 0.6, sd) * ss(0.9, 0.65, sd) * ss(0.004, 0.018, dy)
    b = b * (1 - hollow)
    skin.at['stub'] = np.clip(b * amt, 0, 1)
    skin.mat[1]['paint'] = [('stub', col, 0.7)]
    return skin


def warpaint(f, skin, col):
    """Two broad strokes across the eyes and one down the chin."""
    h = f.h
    v = skin.v
    q = f.q
    eye = h.at('eye.L')
    dy = (v[:, 1] - eye[1]) / q
    z = v[:, 2] - f.P['head'][2]
    k = ss(0.017, 0.012, np.abs(dy + 0.004 + 0.12 * np.abs(v[:, 0]) * 0)) * ss(0.0, 0.02, z)
    x = np.abs(v[:, 0]) / q
    k = np.maximum(
        k, ss(0.006, 0.003, np.abs(x - 0.040)) * ss(-0.075, -0.065, dy) * ss(0.0, -0.01, dy) * ss(0, 0.02, z)
    )
    k = np.maximum(k, ss(0.007, 0.004, x) * ss(-0.125, -0.115, dy) * ss(-0.075, -0.085, dy) * (z > 0.02))
    skin.at['stub'] = np.clip(k, 0, 1) * 0.85
    skin.mat[1]['paint'] = [('stub', col, 0.8)]
    return skin


def band_paint(f, m):
    """Rings and strokes of woad on the upper arms."""
    k = np.zeros(len(m.v))
    for S in 'LR':
        t = f.limb(m.v, 'arm', S, 0) / np.linalg.norm(f.P['fore' + S] - f.P['arm' + S])
        on = f.isarm(m, S) > 0.4
        a = np.arctan2(m.v[:, 2] - f.P['arm' + S][2], m.v[:, 1] - f.P['arm' + S][1])
        s = np.maximum(ss(0.05, 0.03, np.abs(t - 0.62)), ss(0.035, 0.02, np.abs(t - 0.76 - 0.05 * np.sin(a * 5))))
        k = np.where(on, np.maximum(k, s), k)
    return k * 0.8


def topknot(f, col, tip, L=0.30):
    """A shaved head with one tied tail."""
    q = f.q
    top_ = f.h.top
    c = np.array([0, top_ - 0.012 * q, f.P['head'][2] - 0.035 * q])
    r = []
    g = np.random.default_rng(4)
    r.append(
        bone(
            tube(
                [c - np.array([0, 0.01, 0]), c + np.array([0, 0.035, -0.012]) * q],
                [0.024 * q, 0.020 * q],
                'leather',
                10,
                col='3a2415',
            ),
            head=1,
        )
    )
    for i in range(26):
        a = g.uniform(-1, 1)
        b = g.uniform(-0.5, 0.5)
        p = [
            c + np.array([a * 0.010, 0.03, -0.012 + b * 0.01]) * q,
            c + np.array([a * 0.022, 0.075 + 0.02 * b, -0.045]) * q,
            c + np.array([a * 0.040, 0.045, -0.115 + 0.02 * b]) * q,
            c + np.array([a * 0.050, -0.06, -0.150 + 0.03 * b]) * q,
            c + np.array([a * 0.045, -0.17 - 0.06 * g.random(), -0.150 + 0.04 * b]) * q,
        ]
        m = tube(curve(p, 12), [0.0085 * q, 0.010 * q, 0.009 * q, 0.006 * q, 0.001], 'hair', 5, False, col=col, tip=tip)
        m.at['tip'] = np.clip((c[1] + 0.06 - m.v[:, 1]) / 0.25, 0, 1)
        r.append(bone(m, head=1))
    return r


def spikes(f, S, mat, n=3, L=0.07, **kw):
    """Horns of iron on the last pauldron()."""
    d = f.last
    r = []
    for i in range(n):
        t = (i - (n - 1) / 2) * 0.62
        o = d['o'] * np.cos(t) + d['fw'] * np.sin(t) * 1.12
        p = d['c'] + o * d['R'] * 0.98 - d['ax'] * 0.01
        r.append(
            bone(
                tube(
                    curve([p, p + o * L * 0.6 * f.q, p + (o * 0.9 + np.array([0, 0.35, 0])) * L * 1.25 * f.q], 8),
                    [0.020 * f.q, 0.014 * f.q, 0.001],
                    mat,
                    8,
                    False,
                    **kw,
                ),
                **{'clav' + S: 0.55, 'arm' + S: 0.45},
            )
        )
    return r


def pelt(f, S, n=140, L=0.09, **kw):
    """Fur on one shoulder."""
    x = 1 if S == 'L' else -1
    q = f.q
    c = f.P['neck']
    b = f.shell(
        lambda m: np.minimum(
            np.minimum(neckhole(f, m, 0.070), m.v[:, 0] * x + 0.035 * q),
            np.where(f.isarm(m, S) > 0.2, -f.limb(m.v, 'arm', S, 0.38), m.v[:, 1] - c[1] + 0.155 * q),
        ),
        'fur',
        0.024,
        0.006,
        8,
        **{**kw, 'tip': None},
    )
    return [
        b,
        tufts(
            b,
            n,
            L * q,
            0.017 * q,
            'fur',
            3,
            0.9,
            lambda p: np.array([x * 0.4, -0.55, 0.4 * np.sign(p[2] - c[2])]),
            0.3,
            0.1,
            lift=0.6,
            **kw,
        ),
    ]


def fangs(f, n=9):
    """A cord of teeth on the breast."""
    q = f.q
    c = f.P['neck'] + np.array([0, -0.02, 0.0]) * q
    T = bvh(*f.pieces)
    r = []
    pts = []
    for i, u in enumerate(np.linspace(-1, 1, n + 4)):
        x = u * 0.088 * q
        y = c[1] - 0.155 * q * (1 - u * u) ** 0.7
        h = T.ray_cast(Vector((x, y, 0.6)), Vector((0, 0, -1)), 1.0)
        pts.append([x, y, (h[0][2] if h[0] is not None else 0.1) + 0.008])
    r.append(bone(tube(curve(pts, 40), 0.0035 * q, 'leather', 5, col='1f130c'), chest=1))
    for i in range(2, n + 2):
        p = np.array(pts[i])
        r.append(
            bone(
                tube(
                    curve([p, p + np.array([0, -0.022, 0.008]) * q, p + np.array([0.004, -0.046, 0.004]) * q], 6),
                    [0.0075 * q, 0.006 * q, 0.001],
                    'bone',
                    6,
                    False,
                ),
                chest=1,
            )
        )
    return r


def circlet(f, mat='gold', y=0.045, w=0.018, gem=None, tilt=-0.10, **kw):
    ey = f.h.at('eye.L')
    b = f.ring(
        [f.skin],
        np.array([0, ey[1] + y * f.q, f.P['head'][2] + 0.012 * f.q]),
        unit(np.array([0, 1, tilt])),
        w * f.q,
        mat,
        0.004,
        0.004,
        48,
        0.25,
        2,
        fit=0,
        **kw,
    )
    b = bone(b, head=1)
    r = [b]
    if gem:
        p, F = f.on(b, 0, 0.003)
        r += [
            bone(ball(p, 0.011 * f.q, 'gem', 6, (0.8, 1.25, 0.6), F, col=gem), head=1),
            bone(
                tube(
                    p
                    + np.array([[np.sin(a) * 0.012, np.cos(a) * 0.016, 0.002] for a in np.linspace(0, 6.283, 17)])
                    * f.q
                    @ np.eye(3),
                    0.0026,
                    mat,
                    5,
                    False,
                ),
                head=1,
            ),
        ]
    return r


def hood(f, mat='cloth', off=0.03, open_=0.055, peak=0.03, tall=1.42, **kw):
    q = f.q
    c = f.P['head'] + np.array([0, 0.07, 0.02]) * q

    def d(m):
        y = f.P['neck'][1] - 0.035 * q
        r = np.hypot((m.v[:, 0]) / (open_ * q), (m.v[:, 1] - c[1] + 0.012 * q) / (tall * open_ * q))
        return np.minimum(m.v[:, 1] - y, np.where(m.v[:, 2] > c[2] + 0.02 * q, (r - 1) * open_ * q, FAR)) * np.where(
            f.isarm(m, 'L') + f.isarm(m, 'R') > 0.02, 0, 1
        ) - np.where(f.isarm(m, 'L') + f.isarm(m, 'R') > 0.02, 1, 0)

    return f.shell(
        d,
        mat,
        off,
        0.008,
        26,
        src=f.skin,
        bend=lambda m: (
            0.004 * noise3(m.v, 18, 1)
            + peak * q * ss(0.06 * q, 0.16 * q, m.v[:, 1] - f.P['head'][1]) * ss(0.02, -0.1, m.v[:, 2] - f.P['head'][2])
        ),
        **kw,
    )


# ---------------------------------------------------------------- hats, lamps and other things people carry
def turn(c, prof, mat, n=36, sq=(1, 1), b=None, R=np.eye(3), t=0.004, **kw):
    """Something round, turned on a lathe: prof is a list of (radius, height), from the outside of the foot to the top."""
    p = np.asarray(prof, float)
    m = plate(
        lambda u, v: (
            c
            + R
            @ np.array(
                [
                    np.sin(u * 2 * np.pi) * sq[0] * np.interp(v * (len(p) - 1), np.arange(len(p)), p[:, 0]),
                    np.interp(v * (len(p) - 1), np.arange(len(p)), p[:, 1]),
                    np.cos(u * 2 * np.pi) * sq[1] * np.interp(v * (len(p) - 1), np.arange(len(p)), p[:, 0]),
                ]
            )
        ),
        n,
        (len(p) - 1) * 2,
        mat,
        t,
        False,
        True,
        **kw,
    )
    return bone(m, **{b: 1}) if b else m


def crown(f, y=0):
    return np.array([0, f.h.at('eye.L')[1] + y * f.q, f.P['head'][2] + 0.022 * f.q])


def widehat(f, mat='leather', r=0.17, h=0.13, droop=0.02, **kw):
    q = f.q
    c = crown(f, 0.052)
    return [
        turn(
            c,
            [
                (r * q, -droop * q),
                (0.13 * q, -0.004 * q),
                (0.098 * q, 0.0),
                (0.097 * q, 0.03 * q),
                (0.085 * q, h * 0.8 * q),
                (0.055 * q, h * q),
                (0.002, h * 0.97 * q),
            ],
            mat,
            40,
            (0.88, 1.08),
            'head',
            **kw,
        ),
        turn(c, [(0.101 * q, 0.004 * q), (0.100 * q, 0.030 * q)], 'leather', 40, (0.88, 1.08), 'head', col='15100c'),
    ]


def kettle(f, mat='steel', **kw):
    q = f.q
    c = crown(f, 0.036)
    return [
        turn(
            c,
            [
                (0.175 * q, -0.030 * q),
                (0.135 * q, -0.002 * q),
                (0.108 * q, 0.006 * q),
                (0.106 * q, 0.035 * q),
                (0.090 * q, 0.080 * q),
                (0.050 * q, 0.108 * q),
                (0.002, 0.116 * q),
            ],
            mat,
            40,
            (0.86, 1.06),
            'head',
            **kw,
        ),
        bone(
            tube(
                np.array(
                    [[np.sin(a) * 0.152 * q, -0.030 * q, np.cos(a) * 0.187 * q] for a in np.linspace(0, 6.2832, 41)]
                )
                + c,
                0.0045 * q,
                mat,
                6,
                False,
                **kw,
            ),
            head=1,
        ),
    ]


def greathelm(f, mat='steel', trim=None, horns=None, open_=0.012, **kw):
    """Closed all round: a slit for the eyes, a raised cross down the front."""
    q = f.q
    c = crown(f, 0)
    z = lambda u: np.cos(u * 2 * np.pi)
    m = plate(
        lambda u, v: (
            c
            + np.array(
                [
                    np.sin(u * 6.28319) * (0.094 + 0.010 * v * (1 - v)) * (1 - 0.55 * ss(0.72, 1, v)) * q,
                    (-0.150 + 0.262 * v + 0.012 * ss(0.75, 1, v)) * q,
                    (z(u) * 0.118 * (1 - 0.55 * ss(0.72, 1, v)) + 0.018 * ss(0.72, 1, z(u)) * (1 - ss(0.6, 1, v))) * q,
                ]
            )
        ),
        40,
        20,
        mat,
        0.005,
        False,
        True,
        trim=trim,
        **kw,
    )
    r = [
        m,
        turn(
            c + np.array([0, 0.122 * q, 0]),
            [(0.044 * q, 0), (0.030 * q, 0.010 * q), (0.002, 0.014 * q)],
            mat,
            24,
            (1, 1.2),
            **kw,
        ),
    ]
    r.append(
        plate(
            lambda u, v: (
                c
                + np.array(
                    [(u - 0.5) * 0.150 * q, (0.004 + (v - 0.5) * open_ * 1.6) * q, (0.142 - 0.30 * (u - 0.5) ** 2) * q]
                )
            ),
            14,
            2,
            'black',
            0.004,
        )
    )
    r += [
        tube(
            np.array([[0, y * q, (0.143 - 0.02 * ss(0.06, 0.11, y)) * q] for y in np.linspace(-0.145, 0.100, 12)]) + c,
            0.0065 * q,
            trim and 'gold' or mat,
            6,
        ),
        tube(
            np.array([[x * q, 0.017 * q, (0.143 - 0.30 * (x / 0.15) ** 2) * q] for x in np.linspace(-0.072, 0.072, 13)])
            + c,
            0.006 * q,
            trim and 'gold' or mat,
            6,
        ),
    ]
    if horns:
        r += [
            tube(
                curve(
                    [
                        c + np.array([s * 0.07, 0.07, 0.0]) * q,
                        c + np.array([s * 0.15, 0.12, -0.01]) * q,
                        c + np.array([s * 0.20, 0.22, 0.01]) * q,
                        c + np.array([s * 0.17, 0.32, 0.04]) * q,
                    ],
                    14,
                ),
                np.array([0.026, 0.021, 0.012, 0.001]) * q,
                horns,
                9,
                tile='wrap',
                ts=(4, 30),
                tb=0.002,
            )
            for s in (1, -1)
        ]
    return [bone(x, head=1) for x in r]


def lantern(p, b, s=1.0, mat='brass'):
    p = np.asarray(p, float)
    r = (
        [
            turn(p, [(0.024 * s, -0.045 * s), (0.026 * s, -0.040 * s), (0.020 * s, -0.036 * s)], mat, 14),
            turn(
                p, [(0.027 * s, 0.030 * s), (0.022 * s, 0.040 * s), (0.008 * s, 0.060 * s), (0.002, 0.062 * s)], mat, 14
            ),
            turn(p, [(0.0165 * s, -0.036 * s), (0.018 * s, 0), (0.0165 * s, 0.030 * s)], 'glow', 12, col='ffb14a'),
        ]
        + [
            tube(
                [
                    p + np.array([np.sin(a) * 0.023, -0.038, np.cos(a) * 0.023]) * s,
                    p + np.array([np.sin(a) * 0.023, 0.032, np.cos(a) * 0.023]) * s,
                ],
                0.0028 * s,
                mat,
                5,
            )
            for a in np.arange(4) * 1.5708 + 0.4
        ]
        + [
            tube(
                np.array([[np.sin(a) * 0.013, 0.070 + np.cos(a) * 0.013, 0] for a in np.linspace(0, 6.2832, 13)]) * s
                + p,
                0.0025 * s,
                mat,
                5,
                False,
            )
        ]
    )
    return [bone(m, **{b: 1}) for m in r]


def candle(p, b, h=0.05, r=0.011, flame=True):
    p = np.asarray(p, float)
    g = np.random.default_rng(int(abs(p.sum()) * 1e5) % 9999)
    m = [tube([p, p + [0, h * 0.5, 0], p + [0, h, 0]], [r * 1.25, r * 1.02, r], 'linen', 10, col='cdbb8e', sws=0.1)] + [
        tube(
            [
                p + [np.sin(a) * r, h * (0.55 + 0.4 * g.random()), np.cos(a) * r],
                p + [np.sin(a) * r * 1.15, h * 0.1 * g.random(), np.cos(a) * r * 1.15],
            ],
            [r * 0.22, r * 0.34],
            'linen',
            5,
            col='cdbb8e',
        )
        for a in g.uniform(0, 6.28, 3)
    ]
    if flame:
        m.append(
            tube(
                [p + [0, h, 0], p + [0, h + 0.012, 0], p + [0, h + 0.036, 0]],
                [0.002, 0.0065, 0.0005],
                'glow',
                6,
                col='ffb040',
            )
        )
    return [bone(x, **{b: 1}) for x in m]


def rope(f, over, y=0.075, r=0.010, tails=True, col='6e5a38'):
    q = f.q
    b = f.ring(
        over,
        [0, f.h.hipY + y * q, f.P['hips'][2]],
        [0, 1, 0],
        0.024 * q,
        'linen',
        0.006,
        0.006,
        60,
        0.4,
        3,
        col=col,
        tile='braid',
        ts=(3, 40),
        tb=0.004,
    )
    p, F = f.on(b, 0.35, 0.004)
    o = [b]
    if tails:
        o += [
            skirtw(
                f.h,
                tube(
                    curve([p, p + F[:, 2] * 0.02 - [0, 0.10 * q, 0], p + F[:, 2] * 0.045 + [x, -L * q, 0]], 12),
                    r * q * 0.8,
                    'linen',
                    7,
                    col=col,
                    tile='braid',
                    ts=(3, 30),
                    tb=0.003,
                ),
                0.9,
            )
            for x, L in ((0.02, 0.34), (-0.015, 0.27))
        ] + [f.like(ball(p, r * 1.7 * q, 'linen', 6, col=col), 'hips')]
    return o


def bandage(f, y, w=0.05, col='8f8468', n=2, tilt=0.0):
    """Linen wound round the head."""
    e = f.h.at('eye.L')
    return [
        bone(
            f.ring(
                [f.skin],
                np.array([0, e[1] + (y + 0.013 * i) * f.q, f.P['head'][2] + 0.012 * f.q]),
                unit(np.array([0.10 * (i - 0.5) * 2, 1, tilt])),
                w * f.q,
                'linen',
                0.003 + 0.002 * i,
                0.003,
                40,
                0.25,
                2,
                fit=0,
                col=col,
                tile='weave',
                ts=(12, 12),
                tb=0.001,
            ),
            head=1,
        )
        for i in range(n)
    ]


def weeds(m, n, L, seed=3, col='2c3a1c', tip='6b7a3a', w=0.012):
    return tufts(m, n, L, w, 'fur', seed, 1.4, np.array([0, -1.0, 0]), 0.3, 0.2, lift=0.25, vary=0.6, col=col, tip=tip)


def arms_bare(f, skin, tone, a=-0.4, **kw):
    return f.bare(
        lambda m: np.maximum(f.arm(m, 'L', a, 9), f.arm(m, 'R', a, 9)), img='skins/textures/' + skin, tone=tone, **kw
    )


# ---------------------------------------------------------------- what death does
def gaunt(f, k=1.0):
    """Sinks the eyes, the cheeks and the temples and takes the end off the nose. To be called before anything is put on."""
    q = f.q
    v = f.skin.v
    on = f.skin.w[:, IDX['head']] > 0.5
    mouth = f.h.J('oris05____head')
    z0 = f.P['head'][2]
    g = lambda c, r: np.exp(-(np.linalg.norm((v - c) / (np.asarray(r) * q), axis=1) ** 2)) * on
    mv = np.zeros_like(v)
    for S, x in (('L', 1), ('R', -1)):
        e = f.h.at('eye.' + S)
        d = np.linalg.norm((v - e)[:, :2], axis=1) / q
        mv[:, 2] -= 0.009 * k * q * np.exp(-(((d - 0.019) / 0.009) ** 2)) * on * (v[:, 2] > z0 + 0.03 * q)
        c = np.array([x * 0.040 * q, mouth[1] + 0.022 * q, mouth[2] - 0.022 * q])
        w = g(c, (0.022, 0.024, 0.040))
        mv[:, 0] -= x * 0.013 * k * q * w
        mv[:, 2] -= 0.008 * k * q * w
        c = np.array([x * 0.070 * q, e[1] + 0.022 * q, z0 + 0.045 * q])
        mv[:, 0] -= x * 0.009 * k * q * g(c, (0.03, 0.022, 0.03))
        c = np.array([x * 0.056 * q, e[1] - 0.020 * q, e[2] - 0.012 * q])
        mv[:, 0] += x * 0.004 * k * q * g(c, (0.014, 0.010, 0.016))
        mv[:, 2] += 0.003 * k * q * g(c, (0.014, 0.010, 0.016))
    n = np.array([0, f.h.at('eye.L')[1] - 0.034 * q, v[on][:, 2].max()])
    mv[:, 2] -= 0.012 * k * q * g(n, (0.014, 0.012, 0.020))
    f.skin.v = v + mv
    f.skin.at['rot'] = _rotten(f)


def _rotten(f, seed=3):
    q = f.q
    v = f.skin.v
    mouth = f.h.J('oris05____head')
    r = ss(0.05, 0.55, noise3(v, 22 / q, seed) * 0.6 + noise3(v, 55 / q, seed + 1) * 0.5) * 0.8
    for S in 'LR':
        e = f.h.at('eye.' + S)
        r = np.maximum(
            r,
            np.exp(-(np.linalg.norm((v - e)[:, :2] / (np.array([0.021, 0.017]) * q), axis=1) ** 2.4))
            * (v[:, 2] > f.P['head'][2] + 0.02 * q),
        )
    return np.clip(
        np.maximum(
            r,
            np.exp(-((np.abs(v[:, 0]) / (0.030 * q)) ** 2) - (np.abs(v[:, 1] - mouth[1]) / (0.007 * q)) ** 2)
            * (v[:, 2] > mouth[2] - 0.03 * q),
        ),
        0,
        1,
    )


def rot(*ms, col='1c1a10', rough=0.45):
    """Paints the blotches on, wherever the skin still shows."""
    for m in ms:
        if 'rot' in m.at:
            m.mat[1]['paint'] = (m.mat[1].get('paint') or []) + [('rot', col, rough)]
    return ms
