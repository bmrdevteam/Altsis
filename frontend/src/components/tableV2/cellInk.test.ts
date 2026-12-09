import { cellInkStyle } from "./cellInk";

describe("cellInkStyle", () => {
  it("returns nothing when no color is given", () => {
    expect(cellInkStyle(undefined)).toEqual({});
  });

  it("maps black to the theme text color", () => {
    expect(cellInkStyle("black")).toEqual({
      color: "var(--accent-1)",
      "--cell-ink": "var(--accent-1)",
    });
    expect(cellInkStyle(" #000 ").color).toBe("var(--accent-1)");
  });

  it("keeps other colors as given", () => {
    expect(cellInkStyle("red")).toEqual({ color: "red", "--cell-ink": "red" });
  });
});
