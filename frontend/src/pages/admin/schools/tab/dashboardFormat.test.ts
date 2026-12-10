import {
  aiFeatureLabel,
  formatAlt,
  formatBytes,
  formatDate,
  formatDeltaPercent,
  formatNumber,
  getDeltaTone,
  responseTimeStatus,
  tokensToAlts,
} from "./dashboardFormat";

describe("dashboardFormat", () => {
  test("formatBytes and formatNumber", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1024)).toBe("1 KB");
    expect(formatNumber(1773)).toBe((1773).toLocaleString());
  });

  test("formatAlt and tokensToAlts", () => {
    expect(formatAlt(0)).toBe("0");
    expect(formatAlt(1.23)).toBe("1.23");
    expect(tokensToAlts(10000)).toBe(1);
    expect(tokensToAlts(5000)).toBe(0.5);
  });

  test("formatDate", () => {
    expect(formatDate("2026-08-07")).toBe("8/7");
  });

  test("delta helpers", () => {
    expect(getDeltaTone({ absolute: 5, percent: 10 })).toBe("up");
    expect(getDeltaTone({ absolute: -5, percent: -10 })).toBe("down");
    expect(getDeltaTone({ absolute: -5, percent: -10 }, true)).toBe("up");
    expect(getDeltaTone({ absolute: 0, percent: 0 })).toBe("flat");
    expect(getDeltaTone({ absolute: null, percent: null })).toBe("none");
    expect(formatDeltaPercent({ absolute: 1, percent: 12.5 })).toBe("+12.5%");
    expect(formatDeltaPercent({ absolute: -1, percent: -3 })).toBe("-3%");
    expect(formatDeltaPercent({ absolute: null, percent: null })).toBeNull();
  });

  test("responseTimeStatus thresholds", () => {
    expect(responseTimeStatus(176)).toBe("success");
    expect(responseTimeStatus(350)).toBe("warning");
    expect(responseTimeStatus(800)).toBe("error");
  });
});

describe("aiFeatureLabel", () => {
  it("labels known features and keeps unknown ones", () => {
    expect(aiFeatureLabel("agent")).toBe("Alter 에이전트");
    expect(aiFeatureLabel("alter-web-search")).toBe("웹 검색");
    expect(aiFeatureLabel("new_feature")).toBe("new_feature");
    expect(aiFeatureLabel("")).toBe("기타");
  });
});
