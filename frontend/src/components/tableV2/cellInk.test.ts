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

  it("maps named status colors to the readable theme variants", () => {
    expect(["green", "blue", "orange", "Red", "gray"].map((name) => cellInkStyle(name).color)).toEqual([
      "var(--status-success-text)",
      "var(--status-info-text)",
      "var(--status-warning-text)",
      "var(--status-error-text)",
      "var(--accent-3)",
    ]);
  });

  it("keeps other colors as given", () => {
    expect(cellInkStyle("#3a44b5")).toEqual({ color: "#3a44b5", "--cell-ink": "#3a44b5" });
  });
});
