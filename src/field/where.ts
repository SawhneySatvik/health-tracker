/** Where a spot on the page is in the picture, from 0 to 1 from its top left corner. The same sum as `uv` in noise.ts. Null: the picture isn't there. */
export function onPicture(x: number, y: number, page: { width: number; height: number; tall: boolean }): [number, number] | null {
  const { width, height, tall } = page, wide = tall ? width : width * 0.5, high = tall ? height * 0.5 : height, from = tall ? 0 : width * 0.5, side = Math.max(wide, high);
  if (x < from || y < 0 || x > width || y > high) return null;
  return [(x - from - wide / 2) / side + 0.5, y / side];
}
/** The other way round: where the whole square picture lies on the page, though only a part of it is seen. `plain`: the picture of a device that can't draw the field, as `.flat` in globals.css puts it. */
export function pictureOn(page: { width: number; height: number; tall: boolean; plain?: boolean }): { left: number; top: number; side: number } {
  const { width, height, tall, plain } = page, wide = tall ? width : width * (plain ? 0.55 : 0.5), high = tall ? height * (plain ? 0.48 : 0.5) : height, side = Math.max(wide, high);
  return { left: width - wide + (wide - side) * (plain ? 0.6 : 0.5), top: plain ? (high - side) * 0.5 : 0, side };
}
