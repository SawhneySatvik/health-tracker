export type BodyMeta = {
  points: number;
  scale: number;
  groups: string[];
  counts: Record<string, number>;
  centres: Record<string, [number, number, number]>;
  credit: string;
};

export type BodyData = {
  meta: BodyMeta;
  position: Int16Array;
  fibre: Int8Array;
  normal: Int8Array;
  along: Uint8Array;
  group: Uint8Array;
};

/** The file holds five blocks, one after another. See scripts/sample-body.mjs. */
export async function loadBody(signal: AbortSignal): Promise<BodyData> {
  const [m, b] = await Promise.all([fetch("/body.json", { signal }), fetch("/body.bin", { signal })]);
  if (!m.ok || !b.ok) throw new Error("The body could not be loaded.");
  const meta = (await m.json()) as BodyMeta;
  const buf = await b.arrayBuffer();
  const n = meta.points;
  return {
    meta,
    position: new Int16Array(buf, 0, n * 3),
    fibre: new Int8Array(buf, n * 6, n * 3),
    normal: new Int8Array(buf, n * 9, n * 3),
    along: new Uint8Array(buf, n * 12, n),
    group: new Uint8Array(buf, n * 13, n),
  };
}
