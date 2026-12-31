/** 그래프 블록: 학생 한 명의 자료를 그린다. 자료 주소는 표의 반복 설정과 같다. */

import type { FilterConfig } from "./dataConnection";

export type ChartType =
  | "bar"
  | "barHorizontal"
  | "barStacked"
  | "line"
  | "area"
  | "pie"
  | "donut"
  | "radar";

/** How rows that share a category are combined into one value */
export type ChartAggregate = "avg" | "sum" | "max" | "min" | "count";

export type ChartSort = "original" | "label" | "valueDesc" | "valueAsc";

/** default: 8 distinct hues; blue / gray: one-hue steps (max 4) */
export type ChartPalette = "default" | "blue" | "gray";

export type ChartHeight = "small" | "medium" | "large";

/** none: no numbers on marks; auto: only end/peak values; all: every mark */
export type ChartValueLabels = "none" | "auto" | "all";

export interface ChartSeriesConfig {
  /** Field in each data row holding the number */
  field: string;
  /** Name shown in legend/tooltip; defaults to the field */
  label?: string;
}

export interface ChartBlockData {
  width?: number;
  title?: string;
  chartType: ChartType;
  /** Same path format as table repeat: "schoolId//evaluation" or "schoolId//archive//label" */
  source: string;
  /** Field whose values become the categories (x axis / slices / spokes) */
  categoryField: string;
  series: ChartSeriesConfig[];
  aggregate: ChartAggregate;
  /** Rows must match every filter (AND) */
  filters: FilterConfig[];
  sort: ChartSort;
  palette: ChartPalette;
  height: ChartHeight;
  valueLabels: ChartValueLabels;
  showLegend: boolean;
  showGrid: boolean;
  smooth: boolean;
  /** Also print the numbers as a table under the chart */
  showTable: boolean;
  unit?: string;
  /** Fixed value-axis range (e.g. 0–100 for scores); empty = automatic */
  min?: number;
  max?: number;
}
