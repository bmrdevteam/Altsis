import { hasInk } from "./sketchPadModel";

const stroke = (erase: boolean, n = 2) => ({
  color: "#000",
  width: 2,
  erase,
  points: Array.from({ length: n }, (_, i) => ({ x: i, y: i })),
});

describe("hasInk", () => {
  test("empty pad has no ink", () => {
    expect(hasInk([])).toBe(false);
  });

  test("eraser strokes alone are not ink", () => {
    expect(hasInk([stroke(true)])).toBe(false);
  });

  test("a pen stroke, even a single dot, is ink", () => {
    expect(hasInk([stroke(true), stroke(false, 1)])).toBe(true);
  });

  test("a stroke with no points is not ink", () => {
    expect(hasInk([stroke(false, 0)])).toBe(false);
  });
});
