"""Landmarks on the skin for the pose code, and which part of the body each point belongs to."""
import numpy as np
from weights import BONES

B = {b: i for i, b in enumerate(BONES)}


def regions(points, w, groups, joints, uv, quads, quad_uv):
    return np.zeros(len(points), int), ["skin"]


def outer(points, among, *ways):
    """For each direction, the point of a set that lies furthest that way."""
    ids = np.flatnonzero(among)
    return [int(ids[np.argmax(points[ids] @ np.array(way, float))]) for way in ways]


def spread(points, among, count, have=()):
    """Points far from each other: the next is always the one furthest from those already chosen."""
    ids = np.flatnonzero(among); chosen = list(have) or [int(ids[np.argmax(points[ids, 1])])]
    gap = np.min([np.linalg.norm(points[ids] - points[c], axis=1) for c in chosen], axis=0)
    out = []
    while len(out) < count:
        i = int(np.argmax(gap)); out.append(int(ids[i])); gap = np.minimum(gap, np.linalg.norm(points[ids] - points[ids[i]], axis=1))
    return out


def make_marks(points, shapes, index, amount, w, quads, groups, joints):
    n = groups[0]["points"][1]
    p, w = points[:n], w[:n]
    main = w.argmax(1)
    of = lambda *bones: np.isin(main, [B[b] for b in bones])  # noqa: E731
    marks = {"crown": outer(p, of("head"), (0, 1, 0))}
    face = p[:, 2] > joints["head"][2]
    marks["head"] = outer(p, of("head"), (0, 0, -1), (0, 0.5, -1), (1, 0.2, 0), (-1, 0.2, 0), (0, 0.45, 1), (0, 0, 1), (0, -1, 0.6)) + marks["crown"]
    trunk = of("spine_01", "spine_02", "spine_03", "pelvis", "clavicle_l", "clavicle_r")
    x, y, z = p.T
    chest_y = (joints["spine_03"][1] + joints["upperarm_l"][1]) / 2
    high = trunk & (np.abs(y - chest_y) < 0.09)
    marks["chest"] = outer(p, high & (np.abs(x) < 0.02), (0, 0, 1)) + outer(p, high & (x > 0.05), (0, 0, 1)) + outer(p, high & (x < -0.05), (0, 0, 1))
    blade = trunk & (np.abs(y - joints["upperarm_l"][1] + 0.06) < 0.05)
    marks["shoulders"] = outer(p, blade & (x > 0.06) & (x < 0.13), (0, 0, -1)) + outer(p, blade & (x < -0.06) & (x > -0.13), (0, 0, -1)) + outer(p, blade & (np.abs(x) < 0.02), (0, 0, -1))
    marks["back"] = marks["shoulders"] + outer(p, high & (x > 0.05), (0, 0, -1)) + outer(p, high & (x < -0.05), (0, 0, -1))
    for s, k in (("l", 1), ("r", -1)):
        b = lambda name: f"{name}_{s}"  # noqa: E731
        foot, toes = of(b("foot")), of(b("ball"))
        low = p[:, 1] < 0.02
        toe = joints[b("ball")]
        marks[b("heel")] = outer(p, foot & low & (z < joints[b("foot")][2]), (k, -2, 0), (-k, -2, 0), (0, -1.5, -1))
        front = (foot | toes) & low & (np.abs(z - toe[2]) < 0.025)
        marks[b("ball")] = outer(p, front, (k, -3, 0), (-k, -3, 0))
        marks[b("toe")] = outer(p, toes, (-k * 0.25, -0.3, 1), (k * 0.4, -0.3, 1))
        knee = np.linalg.norm(p - joints[b("calf")], axis=1) < 0.1
        marks[b("knee")] = outer(p, knee & of(b("calf"), b("thigh")), (0, 0, 1), (0, -0.6, 1), (0, 0.6, 1), (k * 0.6, 0, 1), (-k * 0.6, 0, 1))
        leg = of(b("calf")); down = joints[b("foot")][1] - joints[b("calf")][1]
        marks[b("shin")] = [outer(p, leg & (np.abs(y - joints[b("calf")][1] - down * t) < 0.015), (0, 0, 1))[0] for t in (0.25, 0.5, 0.75)]
        marks[b("instep")] = outer(p, foot & (np.abs(z - (joints[b("foot")][2] * 0.5 + toe[2] * 0.5)) < 0.02), (0, 1, 0.3)) + outer(p, toes, (0, 1, 0.2))
        # The seat: the low back of each buttock, and the side of the hip for lying on it.
        near = (of("pelvis", b("thigh"))) & (x * k > 0.02) & (y > joints[b("thigh")][1] - 0.13) & (y < joints["spine_01"][1] + 0.05)
        marks[b("hip")] = outer(p, near & (x * k < 0.12), (0, 0, -1), (0, -0.6, -1), (0, 0.6, -1), (0, -1, -0.6)) + spread(p, near & (z < joints[b("thigh")][2]) & (x * k < 0.14), 8) + outer(p, near, (k, 0, 0))
        # Palm frame from the knuckles.
        wrist, mid = joints[b("hand")], joints[b("middle_01")]
        fingers = mid - wrist; fingers /= np.linalg.norm(fingers)
        across = joints[b("index_01")] - joints[b("pinky_01")]; across -= fingers * (across @ fingers); across /= np.linalg.norm(across)
        palm = np.cross(fingers, across) * k
        hand = of(b("hand"), *[b(f"{f}_01") for f in ("index", "middle", "ring", "pinky")])
        reach = (p - wrist) @ fingers
        heel, pads = hand & (reach < 0.035) & (reach > 0.005), hand & (np.abs(reach - np.linalg.norm(mid - wrist)) < 0.02)
        marks[b("hand")] = outer(p, heel, palm + 0.6 * across, palm - 0.6 * across) + outer(p, pads, palm + 0.6 * across, palm - 0.6 * across)
        marks[b("fingers")] = [outer(p, of(b(f"{f}_03")), fingers)[0] for f in ("index", "middle", "ring", "pinky")] + outer(p, of(b("thumb_03")), across)
        marks[b("knuckles")] = outer(p, pads, -palm + 0.4 * across, -palm - 0.4 * across)
        fore = joints[b("hand")] - joints[b("lowerarm")]; fore = fore / np.linalg.norm(fore)
        upper = joints[b("lowerarm")] - joints[b("upperarm")]; upper = upper / np.linalg.norm(upper)
        point = upper - fore; point /= np.linalg.norm(point)
        marks[b("elbow")] = outer(p, np.linalg.norm(p - joints[b("lowerarm")], axis=1) < 0.08, point)
        under = upper - fore * (upper @ fore); under /= np.linalg.norm(under)
        along = (p - joints[b("lowerarm")]) @ fore
        marks[b("forearm")] = marks[b("elbow")] + [outer(p, of(b("lowerarm"), b("hand")) & (np.abs(along - t) < 0.012), under)[0] for t in (0.1, 0.17, 0.22)]
        ribs = trunk & (np.abs(y - joints["spine_03"][1]) < 0.05)
        marks[b("side")] = outer(p, ribs, (k, 0, 0)) + [marks[b("hip")][-1]]
    named = [i for v in marks.values() for i in v]
    fingers_too = ~np.isin(main, [B[f"{f}_0{i}_{s}"] for f in ("thumb", "index", "middle", "ring", "pinky") for i in (1, 2, 3) for s in "lr"])
    inside = (p[:, 2] < joints["head"][2] + 0.06) | (np.abs(x) > 0.03) | (main != B["head"])  # leaves out the mouth
    # Half of them on the left, and the same ones in the mirror, so both sides always feel the same.
    half = spread(p, fingers_too & inside & (x > 0.004), 90, named)
    marks["skin"] = [j for i in half for j in (i, int(np.argmin(np.linalg.norm(p - p[i] * (-1, 1, 1), axis=1))))]
    rows = []
    for part, ids in marks.items():
        for i in ids:
            used = [c for c in range(4) if amount[i, c] > 0]
            rows.append({"part": part, "on": [int(index[i, c]) for c in used], "by": [round(int(amount[i, c]) / 255, 3) for c in used],
                         "base": points[i], "moves": [d[i] for d in shapes.values()]})
    return rows
