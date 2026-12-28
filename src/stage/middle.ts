// The middle of the limb each point belongs to. When a joint bends, the skin keeps its distance from this line, so it never thins out.
import { SKIN_BONES, type Rest } from "@taal/body";

const FINGER = /^(thumb|index|middle|ring|pinky)_/, ARM = /^(arm_|shoulder|upperarm|elbow|lowerarm|forearm|wrist|hand)/, LEG = /^(hip|leg|thigh|knee|calf|shin|ankle|foot|ball)/;

export function middles(at: Float32Array, joints: Uint8Array, weights: Uint8Array, rest: Rest): Float32Array {
  const n = at.length / 3, out = new Float32Array(n * 3), j = rest.joints, names: string[] = ["trunk"], lines: number[][] = [["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head"].flatMap((x) => [...j[x]])];
  const chain = SKIN_BONES.map((b) => {
    const s = b.slice(-1), key = FINGER.test(b) ? `${b.split("_")[0]}_${s}` : ARM.test(b) ? `arm_${s}` : LEG.test(b) ? `leg_${s}` : "trunk";
    if (!names.includes(key)) {
      names.push(key);
      lines.push((key.startsWith("arm") ? [`upperarm_${s}`, `lowerarm_${s}`, `hand_${s}`, `middle_01_${s}`] : key.startsWith("leg") ? [`thigh_${s}`, `calf_${s}`, `foot_${s}`, `ball_${s}`] : ["01", "02", "03"].map((k) => `${b.split("_")[0]}_${k}_${s}`)).flatMap((x): number[] => (j[x] ? [...j[x]] : [])));
    }
    return names.indexOf(key);
  });
  // tens of thousands of points: nothing is made inside this loop
  let px = 0, py = 0, pz = 0, cx = 0, cy = 0, cz = 0;
  /** Adds the nearest point on a line through several joints. */
  const nearest = (l: number[], much: number) => {
    let bx = l[0], by = l[1], bz = l[2], least = 1e9;
    for (let i = 0; i + 5 < l.length; i += 3) {
      const wx = l[i + 3] - l[i], wy = l[i + 4] - l[i + 1], wz = l[i + 5] - l[i + 2], t = Math.max(0, Math.min(1, ((px - l[i]) * wx + (py - l[i + 1]) * wy + (pz - l[i + 2]) * wz) / (wx * wx + wy * wy + wz * wz || 1)));
      const qx = l[i] + wx * t, qy = l[i + 1] + wy * t, qz = l[i + 2] + wz * t, d = (px - qx) ** 2 + (py - qy) ** 2 + (pz - qz) ** 2; if (d < least) { least = d; bx = qx; by = qy; bz = qz; }
    }
    cx += bx * much; cy += by * much; cz += bz * much;
  };
  for (let i = 0; i < n; i++) {
    px = at[i * 3]; py = at[i * 3 + 1]; pz = at[i * 3 + 2]; cx = cy = cz = 0;
    let on = 0; for (let k = 0; k < 4; k++) if (chain[joints[i * 4 + k]]) on += weights[i * 4 + k] / 255;
    // where a limb meets the trunk, the limb's own joint is what everything turns about
    const t = Math.min(1, on / 0.2), pull = t * t * (3 - 2 * t); if (pull < 1) nearest(lines[0], 1 - pull);
    if (on) for (let k = 0; k < 4; k++) {
      const line = chain[joints[i * 4 + k]]; let w = weights[i * 4 + k]; if (!line || !w) continue;
      let seen = false; for (let m = 0; m < 4; m++) if (m !== k && weights[i * 4 + m] && chain[joints[i * 4 + m]] === line) { if (m < k) seen = true; else w += weights[i * 4 + m]; }
      if (!seen) nearest(lines[line], (pull * w) / 255 / on);
    }
    out[i * 3] = cx; out[i * 3 + 1] = cy; out[i * 3 + 2] = cz;
  }
  return out;
}
