import { isDesignStyle, resolveDesignStyle } from "./designStyle";

describe("isDesignStyle", () => {
  it("accepts only the two styles", () => {
    expect(isDesignStyle("classic")).toBe(true);
    expect(isDesignStyle("modern")).toBe(true);
    expect(isDesignStyle("warm")).toBe(false);
    expect(isDesignStyle(undefined)).toBe(false);
  });
});

describe("resolveDesignStyle", () => {
  it("keeps a stored style whatever the theme", () => {
    expect(resolveDesignStyle("classic", "warm")).toBe("classic");
    expect(resolveDesignStyle("modern", "dark")).toBe("modern");
  });

  it("gives earlier warm-theme users the modern style", () => {
    expect(resolveDesignStyle(null, "warm")).toBe("modern");
  });

  it("defaults to classic otherwise, ignoring unknown values", () => {
    expect(resolveDesignStyle(null, "light")).toBe("classic");
    expect(resolveDesignStyle("fancy", null)).toBe("classic");
  });
});
