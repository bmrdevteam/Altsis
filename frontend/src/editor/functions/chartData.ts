import i18n from "i18n";
import { intlLocale } from "i18n/format";
import _ from "lodash";
import {
  ChartAggregate,
  ChartBlockData,
  ChartPalette,
  ChartSort,
} from "../types";
import { matchesDataFilter, normalizeFilterValue } from "./dataConnFilters";
import { fillSubjectItems } from "./subjectItemFallback";

/** More lines/bar groups than this stop being readable on one chart. */
export const MAX_SERIES = 4;

/** Colors available per palette; pie slices beyond this fold into "기타". */
export const PALETTE_SIZE: Record<ChartPalette, number> = {
  default: 8,
  blue: 4,
  gray: 4,
};

export const otherCategory = (): string => i18n.t("editor:chart.other");

export type ChartRow = Record<string, any>;

export interface ChartSeries {
  field: string;
  label: string;
  /** One value per category; null when the category has no number */
  values: (number | null)[];
}

export interface ChartData {
  categories: string[];
  series: ChartSeries[];
}

export function createDefaultChartData(): ChartBlockData {
  return {
    width: 100,
    title: "",
    chartType: "bar",
    source: "",
    categoryField: "",
    series: [],
    aggregate: "avg",
    filters: [],
    sort: "original",
    palette: "default",
    height: "medium",
    valueLabels: "auto",
    showLegend: true,
    showGrid: true,
    smooth: false,
    showTable: false,
    unit: "",
  };
}

/** Fill in settings missing from older or partial chart blocks. */
export function withChartDefaults(
  data: Partial<ChartBlockData> | undefined
): ChartBlockData {
  return { ...createDefaultChartData(), ...(data ?? {}) };
}

/**
 * Rows for a data source path in the parser's dbData, e.g.
 * "schoolId//evaluation" -> dbData[schoolId].evaluation.
 * A single record (non-repeating archive item) becomes one row.
 */
export function getChartRows(dbData: any, source: string): ChartRow[] {
  if (!source || !dbData) return [];
  const value = _.get(dbData, source.split("//"));
  if (Array.isArray(value)) {
    return fillSubjectItems(value.filter((v) => v !== null && typeof v === "object"), dbData, source);
  }
  if (value !== null && typeof value === "object") return [value];
  return [];
}

/** A number from a stored value ("95", "1,200", 3.5); null for text like "A". */
export function toChartNumber(value: any): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const n = parseFloat(value.replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : null;
}

function aggregateRows(
  rows: ChartRow[],
  field: string,
  kind: ChartAggregate
): number | null {
  if (kind === "count") {
    return rows.filter((r) => normalizeFilterValue(r?.[field]) !== "").length;
  }
  const nums = rows
    .map((r) => toChartNumber(r?.[field]))
    .filter((n): n is number => n !== null);
  if (nums.length === 0) return null;
  switch (kind) {
    case "sum":
      return _.sum(nums);
    case "max":
      return Math.max(...nums);
    case "min":
      return Math.min(...nums);
    case "avg":
    default:
      return _.sum(nums) / nums.length;
  }
}

function sortOrder(
  categories: string[],
  firstValues: (number | null)[],
  sort: ChartSort
): number[] {
  const idx = categories.map((_c, i) => i);
  if (sort === "label") {
    return idx.sort((a, b) =>
      categories[a].localeCompare(categories[b], "ko", { numeric: true })
    );
  }
  if (sort === "valueDesc" || sort === "valueAsc") {
    const dir = sort === "valueDesc" ? -1 : 1;
    return idx.sort((a, b) => {
      const va = firstValues[a];
      const vb = firstValues[b];
      if (va === null && vb === null) return a - b;
      if (va === null) return 1; // categories without a value go last
      if (vb === null) return -1;
      return va === vb ? a - b : (va - vb) * dir;
    });
  }
  return idx;
}

/**
 * Group rows by the category field and combine each series with the chosen
 * aggregate. Rows with an empty category are left out.
 */
export function buildChartData(
  rows: ChartRow[],
  config: Pick<
    ChartBlockData,
    "categoryField" | "series" | "aggregate" | "filters" | "sort"
  >
): ChartData {
  const seriesConfig = (config.series ?? [])
    .filter((s) => s.field)
    .slice(0, MAX_SERIES);
  if (!config.categoryField || seriesConfig.length === 0) {
    return { categories: [], series: [] };
  }

  const groups = new Map<string, ChartRow[]>();
  for (const row of rows) {
    if (!(config.filters ?? []).every((f) => matchesDataFilter(row, f))) {
      continue;
    }
    const key = normalizeFilterValue(row?.[config.categoryField]);
    if (key === "") continue;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  const categories = Array.from(groups.keys());
  const series: ChartSeries[] = seriesConfig.map((s) => ({
    field: s.field,
    label: s.label || s.field,
    values: categories.map((c) =>
      aggregateRows(groups.get(c) ?? [], s.field, config.aggregate)
    ),
  }));

  const order = sortOrder(categories, series[0].values, config.sort);
  return {
    categories: order.map((i) => categories[i]),
    series: series.map((s) => ({
      ...s,
      values: order.map((i) => s.values[i]),
    })),
  };
}

/**
 * Keep the largest `maxSlices - 1` categories of the first series and add the
 * rest up as "기타", so a pie never needs more colors than the palette has.
 * Only the first series is kept: a pie shows one measure.
 */
export function foldForPie(data: ChartData, maxSlices: number): ChartData {
  const first = data.series[0];
  if (!first) return data;
  const slices = data.categories
    .map((c, i) => ({ c, v: first.values[i] }))
    .filter((s): s is { c: string; v: number } => s.v !== null && s.v > 0);
  if (slices.length <= maxSlices) {
    return {
      categories: slices.map((s) => s.c),
      series: [{ ...first, values: slices.map((s) => s.v) }],
    };
  }
  const keep = _.orderBy(slices, ["v"], ["desc"]).slice(0, maxSlices - 1);
  const keptNames = new Set(keep.map((s) => s.c));
  const kept = slices.filter((s) => keptNames.has(s.c)); // original order
  const rest = _.sum(slices.filter((s) => !keptNames.has(s.c)).map((s) => s.v));
  return {
    categories: [...kept.map((s) => s.c), otherCategory()],
    series: [{ ...first, values: [...kept.map((s) => s.v), rest] }],
  };
}

/** 눈금 간격. whole이면 정수만(개수에 0.5나 2.5가 나오지 않게). */
function niceStep(rough: number, whole = false): number {
  if (whole && rough <= 1) return 1;
  const exp = Math.floor(Math.log10(rough));
  const base = Math.pow(10, exp);
  const f = rough / base;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 && !(whole && base < 10) ? 2.5 : f <= 5 ? 5 : 10;
  return nice * base;
}

/** Round axis bounds outwards to clean tick values (0, 20, 40 …). */
export function niceScale(
  min: number,
  max: number,
  tickCount = 5,
  whole = false
): { min: number; max: number; ticks: number[] } {
  let lo = min;
  let hi = max;
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
    lo = 0;
    hi = 1;
  }
  if (lo === hi) {
    if (hi === 0) hi = 1;
    else if (hi > 0) lo = 0;
    else hi = 0;
  }
  const step = niceStep((hi - lo) / Math.max(1, tickCount - 1), whole);
  const niceMin = Math.floor(lo / step) * step;
  const niceMax = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = niceMin; t <= niceMax + step / 2; t += step) {
    ticks.push(Number(t.toFixed(10)));
  }
  return { min: niceMin, max: niceMax, ticks };
}

/** What the chart settings say about the value axis, for valueDomain. */
export const axisSettings = ({ min, max, aggregate }: Pick<ChartBlockData, "min" | "max" | "aggregate">) => ({
  min,
  max,
  whole: aggregate === "count",
});

/**
 * Value range to draw. Bars and areas always include 0 (they grow from the
 * baseline); stacked charts use the stack totals. A fixed min/max from the
 * settings wins.
 */
export function valueDomain(
  data: ChartData,
  opts: {
    stacked?: boolean;
    includeZero?: boolean;
    /** 개수처럼 정수뿐인 값: 눈금도 정수로 */
    whole?: boolean;
    min?: number;
    max?: number;
  }
): { min: number; max: number; ticks: number[] } {
  let values: number[];
  if (opts.stacked) {
    values = data.categories.flatMap((_c, i) => {
      let pos = 0;
      let neg = 0;
      for (const s of data.series) {
        const v = s.values[i] ?? 0;
        if (v >= 0) pos += v;
        else neg += v;
      }
      return [pos, neg];
    });
  } else {
    values = data.series.flatMap((s) =>
      s.values.filter((v): v is number => v !== null)
    );
  }
  if (opts.includeZero) values.push(0);
  const scale = niceScale(
    values.length ? Math.min(...values) : 0,
    values.length ? Math.max(...values) : 1,
    undefined,
    opts.whole
  );
  const hasMin = typeof opts.min === "number" && Number.isFinite(opts.min);
  const hasMax = typeof opts.max === "number" && Number.isFinite(opts.max);
  if (!hasMin && !hasMax) return scale;
  const lo = hasMin ? (opts.min as number) : scale.min;
  const hi = hasMax ? (opts.max as number) : scale.max;
  if (hi <= lo) return scale;
  // Keep the user's exact bounds; ticks still land on clean values.
  const inner = niceScale(lo, hi, undefined, opts.whole);
  return {
    min: lo,
    max: hi,
    ticks: inner.ticks.filter((t) => t >= lo - 1e-9 && t <= hi + 1e-9),
  };
}

export function formatChartValue(value: number | null, unit?: string): string {
  if (value === null || !Number.isFinite(value)) return "–";
  const text = value.toLocaleString(intlLocale(), { maximumFractionDigits: 2 });
  return unit ? `${text}${unit}` : text;
}

/** Placeholder numbers so the editor can show the chart's shape. */
export function sampleChartData(config: ChartBlockData): ChartData {
  const categories =
    config.categoryField === "학년도"
      ? ["2024", "2025", "2026"]
      : config.categoryField === "학년"
      ? ["1", "2", "3"]
      : [1, 2, 3, 4, 5].map((n) => i18n.t("editor:chart.sampleItem", { n }));
  const seriesConfig = (config.series ?? [])
    .filter((s) => s.field)
    .slice(0, MAX_SERIES);
  const series = (seriesConfig.length ? seriesConfig : [{ field: i18n.t("editor:c.value") }]).map(
    (s, si) => ({
      field: s.field,
      label: ("label" in s && s.label) || s.field,
      values: categories.map((_c, ci) => 55 + ((ci * 29 + si * 17 + 11) % 40)),
    })
  );
  return { categories, series };
}
