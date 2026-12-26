/** Where a spot on the page is in the picture, from 0 to 1 from its top left corner. The same sum as `uv` in noise.ts. Null: the picture isn't there. */
export function onPicture(x: number, y: number, page: { width: number; height: number; tall: boolean }): [number, number] | null {
  const { width, height, tall } = page, wide = tall ? width : width * 0.6, high = tall ? height * 0.5 : height, from = tall ? 0 : width * 0.4, side = Math.max(wide, high);
  if (x < from || y < 0 || x > width || y > high) return null;
  return [(x - from - wide / 2) / side + 0.5, y / side];
}
