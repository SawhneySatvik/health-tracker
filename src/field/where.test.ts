import { expect, it } from "vitest";
import { onPicture, pictureOn } from "./where";

it("finds a spot of the page in the picture, on a phone and on a wide screen", () => {
  const phone = { width: 390, height: 844, tall: true }, wide = { width: 1440, height: 900, tall: false };
  // the picture is a square, as wide as its half is high, and hangs from the top in the middle
  expect(onPicture(195, 0, phone)).toEqual([0.5, 0]); expect(onPicture(195, 211, phone)).toEqual([0.5, 0.5]); expect(onPicture(0, 422, phone)![0]).toBeCloseTo(0.5 - 195 / 422);
  expect(onPicture(1080, 450, wide)).toEqual([0.5, 0.5]); expect(onPicture(720, 0, wide)![0]).toBeCloseTo(0.5 - 360 / 900);
  // where the words are there is no picture
  expect(onPicture(195, 500, phone)).toBeNull(); expect(onPicture(300, 450, wide)).toBeNull();
});
it("puts a spot of the picture back on the page where a finger finds it", () => {
  for (const page of [{ width: 390, height: 844, tall: true }, { width: 740, height: 900, tall: true }, { width: 1440, height: 900, tall: false }, { width: 2200, height: 800, tall: false }]) {
    const { left, top, side } = pictureOn(page), spot = onPicture(left + 0.6 * side, top + 0.3 * side, page)!; expect(spot[0]).toBeCloseTo(0.6); expect(spot[1]).toBeCloseTo(0.3);
  }
});
it("knows where the plain picture lies too: 55 in 100 of the page wide, cut to fit, a little to the right of its middle", () => {
  const { left, top, side } = pictureOn({ width: 1440, height: 900, tall: false, plain: true }); expect(side).toBe(900); expect(top).toBe(0); expect(left).toBeCloseTo(1440 * 0.45 - 0.6 * (900 - 792));
  const phone = pictureOn({ width: 390, height: 844, tall: true, plain: true }); expect(phone.side).toBeCloseTo(405.12); expect(phone.top).toBeCloseTo(0);
});
