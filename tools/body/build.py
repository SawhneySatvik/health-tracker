#!/usr/bin/env python3
"""Makes public/body/person.bin, person.json and packages/body/src/frame.ts from the public-domain body data.

  node tools/body/fetch.mjs <folder>
  python3 -I tools/body/build.py <folder>

person.* is the skin, for drawing. frame.ts is the small part the pose code needs at once: joints, landmarks, radii.
Metres, y up, facing +z, the mover's left at +x, feet on y = 0.
"""
import gzip, json, sys
from pathlib import Path
import numpy as np
from scipy import sparse

sys.dont_write_bytecode = True
DATA = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).resolve().parent))
from shapes import SEXES, make_shapes            # noqa: E402
from weights import BONES, extra_bones, skin_weights  # noqa: E402
from marks import make_marks, regions            # noqa: E402

GROUPS = [("body", ["body"]), ("tongue", ["helper-tongue"]), ("eyes", ["helper-l-eye", "helper-r-eye"]),
          ("lashes", ["helper-l-eyelashes-1", "helper-l-eyelashes-2", "helper-r-eyelashes-1", "helper-r-eyelashes-2"]),
          ("teeth", ["helper-upper-teeth", "helper-lower-teeth"]), ("tights", ["helper-tights"]), ("skirt", ["helper-skirt"]), ("hair", ["helper-hair"])]


def read_obj(path):
    points, uvs, faces, corners, group = [], [], {}, {}, None
    for line in open(path):
        part = line.split()
        if not part: continue
        if part[0] == "v": points.append([float(x) for x in part[1:4]])
        elif part[0] == "vt": uvs.append([float(x) for x in part[1:3]])
        elif part[0] == "g": group = part[1]
        elif part[0] == "f":
            pairs = [p.split("/") for p in part[1:]]
            faces.setdefault(group, []).append([int(p[0]) - 1 for p in pairs])
            corners.setdefault(group, []).append([int(p[1]) - 1 if len(p) > 1 and p[1] else 0 for p in pairs])
    return np.array(points), np.array(uvs), faces, corners


def reader(points):
    cache = {}
    def target(name):
        if name not in cache:
            d = np.zeros_like(points)
            with gzip.open(DATA / "targets" / f"{name}.target.gz", "rt") as f:
                for line in f:
                    a = line.split()
                    if a and a[0][0] != "#": d[int(a[0])] += [float(x) for x in a[1:4]]
            cache[name] = d
        return cache[name]
    return target


class Packer:
    """Lays arrays end to end and remembers where each one is."""
    def __init__(self): self.bytes, self.map = bytearray(), {}
    def add(self, name, a, **more):
        a = np.ascontiguousarray(a)
        while len(self.bytes) % 4: self.bytes.append(0)
        self.map[name] = {"at": len(self.bytes), "n": int(a.size), "type": a.dtype.name, **more}
        self.bytes += a.tobytes()


def quantise(d, fine=0.00012):
    """Whole numbers with one scale. One byte each when that is still finer than `fine` metres."""
    top = float(np.abs(d).max()) or 1.0
    kind, most = (np.int8, 127) if top / 127 <= fine else (np.int16, 32767)
    return np.round(d / top * most).astype(kind), top / most


def main():
    points, uvs, faces, corners = read_obj(DATA / "3dobjs/base.obj")
    target = reader(points)
    vgroups = json.loads((DATA / "mesh_metadata/basemesh_vertex_groups.json").read_text())
    rig = json.loads((DATA / "rigs/standard/rig.game_engine.json").read_text())
    assert sorted(rig) == sorted(BONES), "The bone names changed"
    raw = json.loads((DATA / "rigs/standard/weights.game_engine.json").read_text())["weights"]

    base, shapes = make_shapes(points, target, faces, vgroups)
    scale = 0.1
    base = base * scale
    ground = base[slice(*[vgroups["joint-ground"][0][0], vgroups["joint-ground"][0][1] + 1])].mean(0)[1]
    base[:, 1] -= ground
    shapes = {k: d * scale for k, d in shapes.items()}

    # Joints: the middle of each marker cube, for the first shape and for every change.
    def cube(name, field): a, b = vgroups[name][0]; return field[a:b + 1].mean(0)
    heads = {b: rig[b]["head"]["cube_name"] for b in BONES}
    tails = {b: rig[b]["tail"].get("cube_name") for b in BONES}
    joints = {b: heads[b] for b in BONES} | {f"{b}_end": tails[b] for b in BONES if b.startswith(("ball", "head", "index_03", "middle_03", "ring_03", "pinky_03", "thumb_03"))}
    joint_base = {j: cube(c, base) for j, c in joints.items()}
    joint_moves = {j: [cube(c, d) for d in shapes.values()] for j, c in joints.items()}

    # Keep only what is drawn, in group order.
    keep, groups, quads, quad_uv = [], [], [], []
    renumber = -np.ones(len(points), int)
    for name, sources in GROUPS:
        face = np.concatenate([np.array(faces[s]) for s in sources]); corner = np.concatenate([np.array(corners[s]) for s in sources])
        ids = np.arange(*[vgroups["body"][0][0], vgroups["body"][0][1] + 1]) if name == "body" else np.unique(face)
        renumber[ids] = np.arange(len(keep), len(keep) + len(ids))
        groups.append({"name": name, "points": [len(keep), len(ids)], "faces": [sum(len(q) for q in quads), len(face)]})
        keep += ids.tolist(); quads.append(renumber[face]); quad_uv.append(corner)
    keep = np.array(keep); quads = np.concatenate(quads); quad_uv = np.concatenate(quad_uv)
    used, quad_uv = np.unique(quad_uv, return_inverse=True); quad_uv = quad_uv.reshape(quads.shape)
    uv = uvs[used]

    weight = np.zeros((len(points), len(BONES)))
    for b, pairs in raw.items():
        for i, w in pairs: weight[int(i), BONES.index(b)] = w
    mean = base + 0.5 * shapes["man"]
    joint_mean = {j: joint_base[j] + 0.5 * joint_moves[j][0] for j in joints}
    index, amount = skin_weights(weight[keep], mean[keep], quads, joint_mean, groups)

    p = Packer()
    q, s = quantise(base[keep]); p.add("base", q, scale=s)
    names = []
    for name, d in shapes.items():
        d = d[keep]; hit = np.flatnonzero(np.linalg.norm(d, axis=1) > 2e-5); names.append(name)
        q, s = quantise(d[hit])
        if len(hit) < len(keep) * 0.7: p.add(f"shape:{name}:on", hit.astype(np.uint16)); p.add(f"shape:{name}", q, scale=s)
        else: q, s = quantise(d); p.add(f"shape:{name}", q, scale=s)
    p.add("uv", np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))
    p.add("quads", quads.astype(np.uint16)); p.add("quad_uv", quad_uv.astype(np.uint16))
    p.add("joint", index.astype(np.uint8)); p.add("weight", amount.astype(np.uint8))
    region, table = regions(base[keep], weight[keep], groups, joint_mean, uv, quads, quad_uv)
    p.add("region", region.astype(np.uint8))

    out = ROOT / "public/body"; out.mkdir(parents=True, exist_ok=True)
    (out / "person.bin").write_bytes(p.bytes)
    about = {"made_from": "MakeHuman body data, CC0", "points": len(keep), "groups": groups, "shapes": names, "regions": table, "parts": p.map}
    (out / "person.json").write_text(json.dumps(about, separators=(",", ":")))

    marks = make_marks(base[keep], {k: d[keep] for k, d in shapes.items()}, index, amount, weight[keep], quads, groups, joint_mean)
    write_frame(names, joint_base, joint_moves, marks)
    print(f"{len(keep)} points, {len(quads)} faces, {len(names)} shapes, {len(marks)} marks, "
          f"{(len(p.bytes) + (out / 'person.json').stat().st_size) / 1e6:.2f} MB")


def write_frame(names, joint_base, joint_moves, marks):
    """Tenths of a millimetre, as whole numbers, so the file stays small."""
    def row(b, moves): return [int(round(x * 1e4)) for v in [b, *moves] for x in v]
    lines = ["// Made by tools/body/build.py from public-domain (CC0) body data. Do not edit by hand.",
             "// Each row: where the point is on the first body, then how far each shape change moves it. Tenths of a millimetre.",
             f"export const SHAPES = {json.dumps(names)} as const;",
             f"export const EXTRAS: readonly (readonly [name: string, parent: string, bone: string, swing: number, twist: number])[] = {json.dumps(extra_bones())};",
             "export const JOINTS: Readonly<Record<string, readonly number[]>> = {"]
    for j, b in joint_base.items(): lines.append(f"  {j}: {json.dumps(row(b, joint_moves[j]), separators=(',', ':'))},")
    lines += ["};", "/** Points on the skin: which part they belong to, the bones they follow and how much, then the row. */",
              "export const MARKS: readonly { part: string; on: readonly number[]; by: readonly number[]; row: readonly number[] }[] = ["]
    for m in marks: lines.append(f"  {{ part: \"{m['part']}\", on: {json.dumps(m['on'])}, by: {json.dumps(m['by'])}, row: {json.dumps(row(m['base'], m['moves']), separators=(',', ':'))} }},")
    lines += ["];", ""]
    (ROOT / "packages/body/src/frame.ts").write_text("\n".join(lines))


if __name__ == "__main__": main()
