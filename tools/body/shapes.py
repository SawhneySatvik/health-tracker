"""The first body (a woman) and every change that can be made to it. All in the data's own units (tenths of a metre)."""
import numpy as np

SEXES = {"woman": "female", "man": "male"}
# The data has three face families. This mix, with the changes in face(), is our starting pair.
MIX = {"caucasian": 0.5, "african": 0.22, "asian": 0.28}


def make_shapes(points, target, faces, vgroups):
    T = target
    def body(sex, muscle="average", weight="average"): return T(f"macrodetails/universal-{SEXES[sex]}-young-{muscle}muscle-{weight}weight")
    def person(sex): return points + body(sex) + sum(k * T(f"macrodetails/{r}-{SEXES[sex]}-young") for r, k in MIX.items())
    def tall(which): return T(f"macrodetails/height/female-young-averagemuscle-averageweight-{which}height")
    def pair(up, down): return (T(up) - T(down)) / 2

    base = person("woman")
    s = {"man": person("man") - base}
    for sex in SEXES:
        mid = body(sex)
        s[f"{sex}_heavy"] = body(sex, "average", "max") - mid
        s[f"{sex}_slim"] = body(sex, "average", "min") - mid
        s[f"{sex}_strong"] = body(sex, "max") - mid
        s[f"{sex}_soft"] = body(sex, "min") - mid
        s[f"{sex}_big"] = body(sex, "max", "max") - body(sex, "max") - body(sex, "average", "max") + mid
    s["tall"], s["short"] = tall("max") * 0.3, tall("min") * 0.3
    s["bust"] = T("breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness")
    s["waist"] = pair("torso/measure-waist-circ-incr", "torso/measure-waist-circ-decr")
    s["hips"] = pair("torso/measure-hips-circ-incr", "torso/measure-hips-circ-decr")
    s["shoulders"] = pair("torso/measure-shoulder-dist-incr", "torso/measure-shoulder-dist-decr")
    s["neck"] = pair("neck/measure-neck-circ-incr", "neck/measure-neck-circ-decr")
    s["legs"] = sum(pair(f"legs/measure-{k}-height-incr", f"legs/measure-{k}-height-decr") for k in ("upperleg", "lowerleg"))
    s["arms"] = sum(pair(f"arms/measure-{k}-length-incr", f"arms/measure-{k}-length-decr") for k in ("upperarm", "lowerarm"))
    s["limbs"] = pair("arms/measure-upperarm-circ-incr", "arms/measure-upperarm-circ-decr") + sum(pair(f"legs/measure-{k}-circ-incr", f"legs/measure-{k}-circ-decr") for k in ("thigh", "calf"))
    s["face_round"] = pair("head/head-fat-incr", "head/head-fat-decr")
    s["face_long"] = pair("head/head-scale-vert-incr", "head/head-scale-vert-decr")
    return base, s
