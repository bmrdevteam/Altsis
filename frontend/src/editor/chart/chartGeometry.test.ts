import {
  arcPath,
  barPath,
  fitLabel,
  labelStride,
  linePath,
  segmentsOf,
  seriesColor,
} from "./chartGeometry";

describe("seriesColor", () => {
  it("uses fixed order for the default palette", () => {
    expect(seriesColor("default", 0, 3)).toBe("var(--chart-default-1)");
    expect(seriesColor("default", 2, 3)).toBe("var(--chart-default-3)");
  });
  it("spreads one-hue palettes across their steps", () => {
    expect(seriesColor("blue", 0, 1)).toBe("var(--chart-blue-3)");
    expect(seriesColor("blue", 0, 2)).toBe("var(--chart-blue-1)");
    expect(seriesColor("blue", 1, 2)).toBe("var(--chart-blue-4)");
    expect(seriesColor("gray", 1, 3)).toBe("var(--chart-gray-3)");
  });
});

describe("barPath", () => {
  it("is empty for a zero-length bar", () => {
    expect(barPath(false, 0, 20, 100, 100)).toBe("");
  });
  it("rounds the value end only (vertical, positive)", () => {
    const d = barPath(false, 10, 20, 100, 40);
    expect(d.startsWith("M10,100")).toBe(true); // square on the baseline
    expect(d).toContain("Q10,40 14,40"); // rounded top-left
  });
  it("grows downward for negative values", () => {
    expect(barPath(false, 10, 20, 100, 140)).toContain("Q10,140 14,140");
  });
  it("draws horizontal bars along x", () => {
    expect(barPath(true, 5, 20, 0, 80).startsWith("M0,5")).toBe(true);
  });
});

describe("linePath", () => {
  const pts = [
    { x: 0, y: 10 },
    { x: 10, y: 0 },
    { x: 20, y: 10 },
  ];
  it("draws straight segments", () => {
    expect(linePath(pts, false)).toBe("M0,10 L10,0 L20,10");
  });
  it("draws one cubic per gap when smooth", () => {
    expect((linePath(pts, true).match(/C/g) ?? []).length).toBe(2);
  });
});

describe("segmentsOf", () => {
  it("splits on nulls", () => {
    expect(segmentsOf([1, 2, null, 3, null])).toEqual([[1, 2], [3]]);
  });
});

describe("arcPath", () => {
  it("draws a pie wedge and a donut segment", () => {
    expect(arcPath(50, 50, 40, 0, 0, Math.PI / 2)).toMatch(
      /^M50,50 L50,10 A40,40 0 0 1/
    );
    expect(arcPath(50, 50, 40, 20, 0, Math.PI)).toContain("A20,20 0 0 0");
  });
  it("handles a full circle", () => {
    expect(
      (arcPath(0, 0, 10, 0, 0, Math.PI * 2).match(/A/g) ?? []).length
    ).toBe(2);
  });
});

describe("labels", () => {
  it("fits text with an ellipsis", () => {
    expect(fitLabel("수학", 100)).toBe("수학");
    expect(fitLabel("통합사회탐구", 40)).toBe("통합사…");
  });
  it("thins labels on narrow bands", () => {
    expect(labelStride(40)).toBe(1);
    expect(labelStride(10)).toBe(3);
  });
});
