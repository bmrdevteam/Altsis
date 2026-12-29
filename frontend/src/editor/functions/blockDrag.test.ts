import { dropIndexFor, dropPositionFor } from "./blockDrag";

describe("dropIndexFor", () => {
  // blocks: [A0, B1, C2, D3]
  it.each([
    [0, 2, "before", 1], // A before C -> B A C D
    [0, 2, "after", 2], // A after C  -> B C A D
    [3, 1, "before", 1], // D before B -> A D B C
    [3, 1, "after", 2], // D after B  -> A B D C
    [0, 3, "after", 3], // A to the end
    [3, 0, "before", 0], // D to the start
  ] as const)("from %i onto %i %s -> %i", (from, target, pos, expected) => {
    expect(dropIndexFor(from, target, pos)).toBe(expected);
  });

  it.each([
    [1, 1, "before"], // onto itself
    [1, 1, "after"],
    [1, 2, "before"], // just before the next block = same place
    [1, 0, "after"], // just after the previous block = same place
  ] as const)("from %i onto %i %s does not move", (from, target, pos) => {
    expect(dropIndexFor(from, target, pos)).toBeNull();
  });
});

describe("dropPositionFor", () => {
  const rect = { left: 100, top: 100, width: 200, height: 40 };

  it("uses the vertical half for stacked blocks", () => {
    expect(dropPositionFor(rect, 290, 110, false)).toBe("before");
    expect(dropPositionFor(rect, 110, 130, false)).toBe("after");
  });

  it("uses the horizontal half for side-by-side blocks", () => {
    expect(dropPositionFor(rect, 150, 135, true)).toBe("before");
    expect(dropPositionFor(rect, 250, 105, true)).toBe("after");
  });
});
