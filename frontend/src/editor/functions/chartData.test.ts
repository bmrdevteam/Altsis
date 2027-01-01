import {
  buildChartData,
  createDefaultChartData,
  foldForPie,
  formatChartValue,
  getChartRows,
  niceScale,
  toChartNumber,
  valueDomain,
} from "./chartData";

const config = (over: Partial<ReturnType<typeof createDefaultChartData>>) => ({
  ...createDefaultChartData(),
  ...over,
});

const rows = [
  { 학년도: "2025", 과목: "수학", "1학기/점수": "90", "2학기/점수": "80" },
  { 학년도: "2025", 과목: "국어", "1학기/점수": "70", "2학기/점수": "A" },
  { 학년도: "2024", 과목: "수학", "1학기/점수": "60", "2학기/점수": "" },
  { 학년도: "", 과목: "체육", "1학기/점수": "100" },
];

describe("getChartRows", () => {
  const db = {
    s1: {
      evaluation: rows,
      archive: { 봉사: [{ 시간: "3" }], 인적: { 이름: "a" } },
    },
  };
  it("reads a list by path", () => {
    expect(getChartRows(db, "s1//evaluation")).toHaveLength(4);
    expect(getChartRows(db, "s1//archive//봉사")).toEqual([{ 시간: "3" }]);
  });
  it("wraps a single record and handles missing data", () => {
    expect(getChartRows(db, "s1//archive//인적")).toEqual([{ 이름: "a" }]);
    expect(getChartRows(db, "s1//archive//없음")).toEqual([]);
    expect(getChartRows(undefined, "s1//evaluation")).toEqual([]);
    expect(getChartRows(db, "")).toEqual([]);
  });
});

describe("toChartNumber", () => {
  it.each([
    ["95", 95],
    ["1,200", 1200],
    [3.5, 3.5],
    ["A", null],
    ["", null],
    [undefined, null],
    [NaN, null],
  ])("%p -> %p", (input, expected) => {
    expect(toChartNumber(input)).toBe(expected);
  });
});

describe("buildChartData", () => {
  it("groups by category and averages, skipping text and empty categories", () => {
    const data = buildChartData(
      rows,
      config({
        categoryField: "학년도",
        series: [
          { field: "1학기/점수" },
          { field: "2학기/점수", label: "2학기" },
        ],
      })
    );
    expect(data.categories).toEqual(["2025", "2024"]);
    expect(data.series[0]).toEqual({
      field: "1학기/점수",
      label: "1학기/점수",
      values: [80, 60],
    });
    expect(data.series[1].label).toBe("2학기");
    expect(data.series[1].values).toEqual([80, null]); // "A" and "" are not numbers
  });

  it.each([
    ["sum", [160, 60]],
    ["max", [90, 60]],
    ["min", [70, 60]],
    ["count", [2, 1]],
  ] as const)("aggregate %s", (aggregate, expected) => {
    const data = buildChartData(
      rows,
      config({
        categoryField: "학년도",
        series: [{ field: "1학기/점수" }],
        aggregate,
      })
    );
    expect(data.series[0].values).toEqual(expected);
  });

  it("applies filters", () => {
    const data = buildChartData(
      rows,
      config({
        categoryField: "학년도",
        series: [{ field: "1학기/점수" }],
        filters: [{ key: "f", by: "과목", operator: "===", value: "수학" }],
      })
    );
    expect(data.series[0].values).toEqual([90, 60]);
  });

  it("sorts by label (numeric) and by value with blanks last", () => {
    const base = { categoryField: "과목", series: [{ field: "2학기/점수" }] };
    expect(
      buildChartData(rows, config({ ...base, sort: "label" })).categories
    ).toEqual(["국어", "수학", "체육"]);
    const desc = buildChartData(rows, config({ ...base, sort: "valueDesc" }));
    expect(desc.categories).toEqual(["수학", "국어", "체육"]);
    expect(desc.series[0].values).toEqual([80, null, null]);
  });

  it("returns nothing until a category and a series are chosen", () => {
    expect(buildChartData(rows, config({ categoryField: "과목" }))).toEqual({
      categories: [],
      series: [],
    });
  });
});

describe("foldForPie", () => {
  const data = {
    categories: ["a", "b", "c", "d", "e"],
    series: [{ field: "v", label: "v", values: [5, 40, 0, 30, 25] }],
  };
  it("drops empty slices and keeps order when it fits", () => {
    expect(foldForPie(data, 8).categories).toEqual(["a", "b", "d", "e"]);
  });
  it("folds the smallest slices into 기타", () => {
    const folded = foldForPie(data, 3);
    expect(folded.categories).toEqual(["b", "d", "기타"]);
    expect(folded.series[0].values).toEqual([40, 30, 30]);
  });
});

describe("scales", () => {
  it("rounds to clean ticks", () => {
    expect(niceScale(3, 97).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(niceScale(5, 5).ticks[0]).toBe(0);
  });

  it("keeps whole ticks for counts", () => {
    expect(niceScale(0, 2, 5, true).ticks).toEqual([0, 1, 2]);
    expect(niceScale(0, 10, 5, true).ticks).toEqual([0, 5, 10]);
    expect(niceScale(0, 100, 5, true).ticks).toEqual([0, 25, 50, 75, 100]);
    for (let max = 1; max <= 300; max++) {
      const { ticks } = niceScale(0, max, 5, true);
      expect(ticks.every(Number.isInteger)).toBe(true);
      expect(ticks.length).toBeLessThanOrEqual(6);
    }
  });
  it("includes zero for bars and sums stacks", () => {
    const data = {
      categories: ["x", "y"],
      series: [
        { field: "a", label: "a", values: [40, 50] },
        { field: "b", label: "b", values: [30, null] },
      ],
    };
    expect(valueDomain(data, { stacked: true, includeZero: true }).max).toBe(
      80
    );
    expect(valueDomain(data, { includeZero: true }).min).toBe(0);
  });
  it("keeps a fixed range", () => {
    const data = {
      categories: ["x"],
      series: [{ field: "a", label: "a", values: [3] }],
    };
    const d = valueDomain(data, { min: 1, max: 5 });
    expect([d.min, d.max]).toEqual([1, 5]);
    expect(d.ticks).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("formatChartValue", () => {
  it("formats with unit and placeholder", () => {
    expect(formatChartValue(1234.567, "점")).toBe("1,234.57점");
    expect(formatChartValue(null)).toBe("–");
  });
});
