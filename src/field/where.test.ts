import { expect, it } from "vitest";
import { onPicture } from "./where";

it("finds a spot of the page in the picture, on a phone and on a wide screen", () => {
  const phone = { width: 390, height: 844, tall: true }, wide = { width: 1440, height: 900, tall: false };
  // the picture is a square, as wide as its half is high, and hangs from the top in the middle
  expect(onPicture(195, 0, phone)).toEqual([0.5, 0]); expect(onPicture(195, 211, phone)).toEqual([0.5, 0.5]); expect(onPicture(0, 422, phone)![0]).toBeCloseTo(0.5 - 195 / 422);
  expect(onPicture(1008, 450, wide)).toEqual([0.5, 0.5]); expect(onPicture(576, 0, wide)![0]).toBeCloseTo(0.5 - 432 / 900);
  // where the words are there is no picture
  expect(onPicture(195, 500, phone)).toBeNull(); expect(onPicture(300, 450, wide)).toBeNull();
});
