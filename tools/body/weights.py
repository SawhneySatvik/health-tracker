"""How the skin follows the bones.

The data gives weights for 53 bones. Blending only those makes a bent hip or a raised arm cave in, and a turned
forearm wring like a wet cloth. So the skin also follows bones that lie in between: a quarter, half and three
quarters of the way round a bend, and part of the way along a twist. The pose code works them out from the 53,
so nobody has to pose them. Every point still follows at most four.
"""
import numpy as np
from scipy import sparse

FINGERS = ["thumb", "index", "middle", "ring", "pinky"]
BONES = ["Root", "pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"] + [
    f"{b}_{s}" for s in "lr" for b in ["clavicle", "upperarm", "lowerarm", "hand", *[f"{f}_0{i}" for f in FINGERS for i in (1, 2, 3)], "thigh", "calf", "foot", "ball"]]

# For one side: the name, the bone before, the bone after, how much of the bend, how much of the twist.
SIDE = [
    ("shoulder_a", "clavicle", "upperarm", 0.25, 0.1), ("shoulder_b", "clavicle", "upperarm", 0.5, 0.2), ("shoulder_c", "clavicle", "upperarm", 0.75, 0.3),
    ("arm_top", "clavicle", "upperarm", 1, 0.4), ("arm_mid", "clavicle", "upperarm", 1, 0.7),
    ("elbow_a", "upperarm", "lowerarm", 0.25, 0.25), ("elbow_b", "upperarm", "lowerarm", 0.5, 0.5), ("elbow_c", "upperarm", "lowerarm", 0.75, 0.75),
    ("forearm_a", "lowerarm", "hand", 0, 0.33), ("forearm_b", "lowerarm", "hand", 0, 0.67), ("forearm_c", "lowerarm", "hand", 0, 1), ("wrist", "lowerarm", "hand", 0.5, 1),
    ("hip_a", "pelvis", "thigh", 0.25, 0), ("hip_b", "pelvis", "thigh", 0.5, 0), ("hip_c", "pelvis", "thigh", 0.75, 0),
    ("leg_top", "pelvis", "thigh", 1, 0), ("leg_mid", "pelvis", "thigh", 1, 0.5),
    ("knee_a", "thigh", "calf", 0.25, 0.25), ("knee_b", "thigh", "calf", 0.5, 0.5), ("knee_c", "thigh", "calf", 0.75, 0.75),
    ("ankle", "calf", "foot", 0.5, 0.5),
]
TRUNK = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01"]


def extra_bones(): return [[f"{n}_{s}", f"{a}_{s}" if a not in TRUNK else a, f"{b}_{s}", bend, twist] for s in "lr" for n, a, b, bend, twist in SIDE]


ALL = BONES + [e[0] for e in extra_bones()]
AT = {b: i for i, b in enumerate(ALL)}


def neighbours(quads, n):
    a = np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)])
    m = sparse.coo_matrix((np.ones(len(a)), (a[:, 0], a[:, 1])), (n, n)).tocsr()
    m = ((m + m.T) > 0).astype(float)
    return sparse.diags(1 / np.maximum(np.asarray(m.sum(1)).ravel(), 1)) @ m


def soften(w, points, quads, joints):
    """Spreads the hand-over at the big joints. The data's own is a little sharp for deep bends."""
    walk = neighbours(quads, len(points))
    near = np.zeros(len(points))
    for s in "lr":
        for j, size, times in [("upperarm", 0.16, 1), ("thigh", 0.19, 1), ("lowerarm", 0.075, 1), ("calf", 0.10, 1), ("hand", 0.05, 0.5), ("foot", 0.06, 0.5), ("clavicle", 0.14, 1)]:
            d = np.linalg.norm(points - joints[f"{j}_{s}"], axis=1)
            near = np.maximum(near, times * np.clip(1.5 * (1 - d / size), 0, 1))
    d = np.abs(points[:, 1] - joints["spine_01"][1]); near = np.maximum(near, 0.6 * np.clip(1 - d / 0.4, 0, 1) * (np.abs(points[:, 0]) < 0.2))
    near = near[:, None]
    for _ in range(6): w = w * (1 - 0.5 * near) + (walk @ w) * 0.5 * near
    # The armpit has the furthest to stretch, and the data hands over there within two fingers' width.
    pit = np.zeros(len(points))
    for s in "lr":
        a, b = joints[f"upperarm_{s}"], joints[f"lowerarm_{s}"]
        pit = np.maximum(pit, np.clip(1.6 * (1 - np.linalg.norm(points - (a + (b - a) * 0.42 - [0, 0.05, 0]), axis=1) / 0.11), 0, 1))
    pit = pit[:, None]
    for _ in range(30): w = w * (1 - 0.6 * pit) + (walk @ w) * 0.6 * pit
    return w / w.sum(1, keepdims=True)


def share(value, stops):
    """Splits 1 between the two stops around `value`. Returns one column a stop."""
    out = np.zeros((len(value), len(stops)))
    value = np.clip(value, stops[0], stops[-1])
    for i in range(len(stops) - 1):
        a, b = stops[i], stops[i + 1]
        inside = (value >= a) & (value <= b if i == len(stops) - 2 else value < b)
        t = (value[inside] - a) / (b - a)
        out[inside, i], out[inside, i + 1] = 1 - t, t
    return out


def along(points, a, b): d = b - a; return (points - a) @ d / (d @ d)
def ease(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)


def skin_weights(w, points, quads, joints, groups):
    w = soften(w, points, quads, joints)
    full = np.zeros((len(points), len(ALL))); full[:, :len(BONES)] = w
    for s in "lr":
        col = lambda b: AT[f"{b}_{s}"]  # noqa: E731
        def hand_over(before, after, middles, ends):
            """Points that follow both sides of a joint follow the bones in between instead."""
            pa, pb = full[:, before].sum(1), full[:, after]
            both = (pa > 1e-4) & (pb > 1e-4)
            t = pb[both] / (pa + pb)[both]; total = (pa + pb)[both]
            parts = share(t, [0, *[m[1] for m in middles], 1])
            keep = full[np.ix_(both, before)] / pa[both][:, None]
            full[np.ix_(both, before)] = keep * (parts[:, 0] * total)[:, None]
            for i, (m, _) in enumerate(middles): full[both, col(m)] += parts[:, i + 1] * total
            full[both, after] = 0; full[both, ends] += parts[:, -1] * total
        def wring(bone, stops, value):
            """Shares a bone's skin along its length, so a twist is spread out."""
            has = full[:, bone] > 0; amount = full[has, bone]; full[has, bone] = 0
            parts = share(value[has], [x[1] for x in stops])
            for i, (b, _) in enumerate(stops): full[has, b] += parts[:, i] * amount
        shaft = lambda a, b: along(points, joints[f"{a}_{s}"], joints[f"{b}_{s}"])  # noqa: E731
        trunk = [AT[b] for b in TRUNK]
        hand_over(trunk + [col("clavicle")], col("upperarm"), [("shoulder_a", 0.25), ("shoulder_b", 0.5), ("shoulder_c", 0.75)], col("upperarm"))
        hand_over(trunk, col("thigh"), [("hip_a", 0.25), ("hip_b", 0.5), ("hip_c", 0.75)], col("thigh"))
        hand_over([col("upperarm")], col("lowerarm"), [("elbow_a", 0.25), ("elbow_b", 0.5), ("elbow_c", 0.75)], col("lowerarm"))
        hand_over([col("thigh")], col("calf"), [("knee_a", 0.25), ("knee_b", 0.5), ("knee_c", 0.75)], col("calf"))
        hand_over([col("lowerarm")], col("hand"), [("wrist", 0.5)], col("hand"))
        hand_over([col("calf")], col("foot"), [("ankle", 0.5)], col("foot"))
        wring(col("upperarm"), [(col("arm_top"), 0), (col("arm_mid"), 0.5), (col("upperarm"), 1)], np.clip((shaft("upperarm", "lowerarm") - 0.1) / 0.75, 0, 1))
        wring(col("thigh"), [(col("leg_top"), 0), (col("leg_mid"), 0.5), (col("thigh"), 1)], ease((shaft("thigh", "calf") - 0.1) / 0.75))
        wring(col("lowerarm"), [(col("lowerarm"), 0), (col("forearm_a"), 0.33), (col("forearm_b"), 0.67), (col("forearm_c"), 1)], np.clip((shaft("lowerarm", "hand") - 0.12) / 0.8, 0, 1))
    top = np.argsort(-full, axis=1)[:, :4]
    amount = np.take_along_axis(full, top, 1); amount /= amount.sum(1, keepdims=True)
    whole = np.round(amount * 255).astype(int); whole[:, 0] += 255 - whole.sum(1)
    return top, whole
