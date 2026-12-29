import i18n from "i18n";
import type { EditorKey } from "components/markdown/editorKey";
import React, { useMemo } from "react";
import Svg from "../../../../assets/svg/Svg";
import style from "../../../editor.module.scss";
import useEditorStore from "../../../store/useEditorStore";
import {
  ChartAggregate,
  ChartBlockData,
  ChartHeight,
  ChartPalette,
  ChartSort,
  ChartType,
  ChartValueLabels,
  FilterConfig,
} from "../../../types";
import { MAX_SERIES, withChartDefaults } from "../../../functions/chartData";
import {
  FILTER_OPERATOR_OPTIONS,
  getFilterFieldOptions,
  operatorNeedsValue,
  withCurrentFieldOption,
} from "../../../functions/dataConnFilters";
import { listDataSources, useDataSourceCatalog } from "../../../functions/useDataSourceCatalog";
import SubSection from "../SubSection";

const CHART_TYPES: { type: ChartType; label: EditorKey }[] = [
  { type: "bar", label: "editor:chart.type.bar" },
  { type: "barHorizontal", label: "editor:chart.type.barHorizontal" },
  { type: "barStacked", label: "editor:chart.type.barStacked" },
  { type: "line", label: "editor:chart.type.line" },
  { type: "area", label: "editor:chart.type.area" },
  { type: "pie", label: "editor:chart.type.pie" },
  { type: "donut", label: "editor:chart.type.donut" },
  { type: "radar", label: "editor:chart.type.radar" },
];

const AGGREGATES: { value: ChartAggregate; label: EditorKey }[] = [
  { value: "avg", label: "editor:chart.agg.avg" },
  { value: "sum", label: "editor:chart.total" },
  { value: "max", label: "editor:chart.agg.max" },
  { value: "min", label: "editor:chart.agg.min" },
  { value: "count", label: "editor:chart.agg.count" },
];

const SORTS: { value: ChartSort; label: EditorKey }[] = [
  { value: "original", label: "editor:chart.sort.original" },
  { value: "label", label: "editor:chart.sort.label" },
  { value: "valueDesc", label: "editor:chart.sort.valueDesc" },
  { value: "valueAsc", label: "editor:chart.sort.valueAsc" },
];

const PALETTES: { value: ChartPalette; label: EditorKey; steps: number }[] = [
  { value: "default", label: "editor:chart.palette.default", steps: 4 },
  { value: "blue", label: "editor:chart.palette.blue", steps: 4 },
  { value: "gray", label: "editor:chart.palette.gray", steps: 4 },
];

const HEIGHTS: { value: ChartHeight; label: EditorKey }[] = [
  { value: "small", label: "editor:chart.size.small" },
  { value: "medium", label: "editor:border.normal" },
  { value: "large", label: "editor:chart.size.large" },
];

const VALUE_LABELS: { value: ChartValueLabels; label: EditorKey }[] = [
  { value: "none", label: "editor:c.none" },
  { value: "auto", label: "editor:chart.labels.auto" },
  { value: "all", label: "editor:find.all" },
];

const WIDTH_OPTIONS = [25, 30, 40, 50, 60, 70, 75, 100];

/** Small picture of each chart type for the type picker. */
const ChartTypeIcon = ({ type }: { type: ChartType }) => {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 22 22",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  switch (type) {
    case "bar":
      return (
        <svg {...common}>
          <path d="M5 18V11M11 18V5M17 18V8" strokeWidth={3} />
        </svg>
      );
    case "barHorizontal":
      return (
        <svg {...common}>
          <path d="M4 5H12M4 11H18M4 17H9" strokeWidth={3} />
        </svg>
      );
    case "barStacked":
      return (
        <svg {...common}>
          <path d="M6 18V13M6 11V8M14 18V12M14 10V4" strokeWidth={3.4} />
        </svg>
      );
    case "line":
      return (
        <svg {...common}>
          <path d="M3 16L8 10L12 13L19 5" />
        </svg>
      );
    case "area":
      return (
        <svg {...common}>
          <path
            d="M3 17L8 10L12 13L19 6V18H3Z"
            fill="currentColor"
            fillOpacity={0.25}
          />
        </svg>
      );
    case "pie":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7.5" />
          <path d="M11 3.5V11L17.5 14.8" />
        </svg>
      );
    case "donut":
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7.5" strokeWidth={3.4} />
        </svg>
      );
    case "radar":
    default:
      return (
        <svg {...common}>
          <path d="M11 3L18.5 8.5L15.6 17.5H6.4L3.5 8.5Z" />
          <path
            d="M11 7L15 9.8L13.5 14H8.5L7.4 10Z"
            fill="currentColor"
            fillOpacity={0.25}
          />
        </svg>
      );
  }
};

/** Choice buttons in one row (segmented control). */
function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: EditorKey }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className={style.chart_segmented} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={value === o.value ? style.active : undefined}
          onClick={() => onChange(o.value)}
        >
          {i18n.t(o.label)}
        </button>
      ))}
    </div>
  );
}

const ChartPanel = () => {
  const selectedBlock = useEditorStore((s) => {
    if (!s.selectedBlockId) return null;
    return s.blocks.find((b) => b.id === s.selectedBlockId) ?? null;
  });
  const updateBlockData = useEditorStore((s) => s.updateBlockData);
  const catalog = useDataSourceCatalog();
  const sources = useMemo(() => listDataSources(catalog), [catalog]);
  const source = (selectedBlock?.data as Partial<ChartBlockData> | undefined)
    ?.source;
  const fields = useMemo(
    () =>
      getFilterFieldOptions(
        source ?? "",
        catalog.schools,
        catalog.archiveData,
        catalog.evaluationData
      ).filter((f) => !f.includes("[")), // chart does its own totals
    [source, catalog]
  );

  if (!selectedBlock || selectedBlock.type !== "chart") return null;

  const blockId = selectedBlock.id;
  const config = withChartDefaults(
    selectedBlock.data as Partial<ChartBlockData>
  );
  const update = (patch: Partial<ChartBlockData>) =>
    updateBlockData(blockId, patch as any);

  const isPie = config.chartType === "pie" || config.chartType === "donut";
  const canSmooth = config.chartType === "line" || config.chartType === "area";
  const seriesRows = config.series.length ? config.series : [{ field: "" }];
  const maxSeries = isPie ? 1 : MAX_SERIES;

  const fieldSelect = (
    value: string,
    onChange: (v: string) => void,
    placeholder: string,
    ariaLabel: string
  ) => (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
      disabled={!config.source}
    >
      <option value="">{placeholder}</option>
      {withCurrentFieldOption(fields, value).map((f) => (
        <option key={f} value={f}>
          {f}
        </option>
      ))}
    </select>
  );

  const setSeries = (
    index: number,
    patch: { field?: string; label?: string }
  ) => {
    const next = seriesRows.map((s, i) =>
      i === index ? { ...s, ...patch } : s
    );
    update({ series: next });
  };

  const setFilter = (index: number, patch: Partial<FilterConfig>) => {
    update({
      filters: config.filters.map((f, i) =>
        i === index ? { ...f, ...patch } : f
      ),
    });
  };

  return (
    <div className={`${style.menu} ${style.chart_panel}`}>
      <div className={style.content}>
        <SubSection label={i18n.t("editor:chart.kind")}>
          <div
            className={style.chart_type_grid}
            role="radiogroup"
            aria-label={i18n.t("editor:chart.kind")}
          >
            {CHART_TYPES.map((t) => (
              <button
                key={t.type}
                type="button"
                role="radio"
                aria-checked={config.chartType === t.type}
                className={
                  config.chartType === t.type ? style.active : undefined
                }
                onClick={() => update({ chartType: t.type })}
              >
                <ChartTypeIcon type={t.type} />
                <span>{i18n.t(t.label)}</span>
              </button>
            ))}
          </div>
        </SubSection>

        <SubSection label={i18n.t("editor:chart.data")}>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:chart.source")}</label>
            <select
              value={config.source}
              onChange={(e) =>
                update({
                  source: e.target.value,
                  categoryField: "",
                  series: [],
                  filters: [],
                })
              }
              aria-label={i18n.t("editor:chart.sourceAria")}
            >
              <option value="">{i18n.t("editor:form.select")}</option>
              {withCurrentFieldOption(
                sources.map((s) => s.value),
                config.source
              ).map((v) => (
                <option key={v} value={v}>
                  {sources.find((s) => s.value === v)?.label ?? v}
                </option>
              ))}
            </select>
          </div>
          <div className={style.grid_item}>
            <label>
              {isPie
                ? i18n.t("editor:chart.slice")
                : config.chartType === "radar"
                ? i18n.t("editor:chart.vertex")
                : i18n.t("editor:chart.category")}
            </label>
            {fieldSelect(
              config.categoryField,
              (v) => update({ categoryField: v }),
              i18n.t("editor:chart.pickCategory"),
              i18n.t("editor:chart.categoryField")
            )}
          </div>
          {seriesRows.slice(0, maxSeries).map((s, i) => (
            <div key={i} className={style.chart_series_row}>
              <label>{i === 0 ? i18n.t("editor:c.value") : ""}</label>
              {fieldSelect(
                s.field,
                (v) => setSeries(i, { field: v }),
                i18n.t("editor:chart.pickValue"),
                i18n.t("editor:chart.valueField", { n: i + 1 })
              )}
              {seriesRows.length > 1 ? (
                <button
                  type="button"
                  className={style.chart_icon_button}
                  aria-label={i18n.t("editor:chart.removeValue", { n: i + 1 })}
                  title={i18n.t("editor:chart.remove")}
                  onClick={() =>
                    update({ series: seriesRows.filter((_s, j) => j !== i) })
                  }
                >
                  <Svg type="x" width="14px" height="14px" />
                </button>
              ) : (
                <span />
              )}
              {s.field && !isPie && seriesRows.length > 1 && (
                <input
                  type="text"
                  className={style.chart_series_name}
                  placeholder={i18n.t("editor:chart.seriesName", { field: s.field })}
                  value={s.label ?? ""}
                  onChange={(e) => setSeries(i, { label: e.target.value })}
                  aria-label={i18n.t("editor:chart.valueName", { n: i + 1 })}
                />
              )}
            </div>
          ))}
          {seriesRows.length < maxSeries && (
            <button
              type="button"
              className={style.chart_add_button}
              disabled={!config.source}
              onClick={() => update({ series: [...seriesRows, { field: "" }] })}
            >
              {i18n.t("editor:chart.addValue", { max: maxSeries })}
            </button>
          )}
          <div className={style.grid_item}>
            <label>{i18n.t("editor:chart.calc")}</label>
            <select
              value={config.aggregate}
              onChange={(e) =>
                update({ aggregate: e.target.value as ChartAggregate })
              }
              aria-label={i18n.t("editor:chart.aggAria")}
              title={i18n.t("editor:chart.aggTitle")}
            >
              {AGGREGATES.map((a) => (
                <option key={a.value} value={a.value}>
                  {i18n.t(a.label)}
                </option>
              ))}
            </select>
          </div>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:data.sort")}</label>
            <select
              value={config.sort}
              onChange={(e) => update({ sort: e.target.value as ChartSort })}
              aria-label={i18n.t("editor:chart.sortAria")}
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {i18n.t(s.label)}
                </option>
              ))}
            </select>
          </div>
          {config.filters.map((f, i) => (
            <div key={f.key} className={style.chart_filter_row}>
              <label>{i18n.t(i === 0 ? "editor:chart.cond" : "editor:chart.and")}</label>
              {fieldSelect(
                f.by,
                (v) => setFilter(i, { by: v }),
                i18n.t("editor:chart.field"),
                i18n.t("editor:chart.condField", { n: i + 1 })
              )}
              <select
                value={f.operator}
                onChange={(e) =>
                  setFilter(i, {
                    operator: e.target.value as FilterConfig["operator"],
                  })
                }
                aria-label={i18n.t("editor:chart.condOp", { n: i + 1 })}
              >
                {FILTER_OPERATOR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {i18n.t(o.label)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={style.chart_icon_button}
                aria-label={i18n.t("editor:chart.condRemove", { n: i + 1 })}
                title={i18n.t("editor:chart.remove")}
                onClick={() =>
                  update({ filters: config.filters.filter((_f, j) => j !== i) })
                }
              >
                <Svg type="x" width="14px" height="14px" />
              </button>
              {operatorNeedsValue(f.operator) && (
                <input
                  type="text"
                  className={style.chart_series_name}
                  placeholder={i18n.t("editor:chart.condValuePh")}
                  value={f.value}
                  onChange={(e) => setFilter(i, { value: e.target.value })}
                  aria-label={i18n.t("editor:chart.condValue", { n: i + 1 })}
                />
              )}
            </div>
          ))}
          <button
            type="button"
            className={style.chart_add_button}
            disabled={!config.source}
            onClick={() =>
              update({
                filters: [
                  ...config.filters,
                  {
                    key: `f-${Date.now().toString(36)}`,
                    by: "",
                    operator: "===",
                    value: "",
                  },
                ],
              })
            }
          >
            {i18n.t("editor:chart.addCond")}
          </button>
        </SubSection>

        <SubSection label={i18n.t("editor:chart.look")}>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:form.title")}</label>
            <input
              type="text"
              value={config.title ?? ""}
              placeholder={i18n.t("editor:chart.titlePh")}
              onChange={(e) => update({ title: e.target.value })}
              aria-label={i18n.t("editor:chart.titleAria")}
            />
          </div>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:chart.color")}</label>
            <div
              className={style.chart_palette_row}
              role="radiogroup"
              aria-label={i18n.t("editor:chart.color")}
            >
              {PALETTES.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  role="radio"
                  aria-checked={config.palette === p.value}
                  className={
                    config.palette === p.value ? style.active : undefined
                  }
                  onClick={() => update({ palette: p.value })}
                  title={i18n.t(p.label)}
                >
                  <span className={style.chart_palette_swatches}>
                    {Array.from({ length: p.steps }, (_x, i) => (
                      <span
                        key={i}
                        style={{
                          backgroundColor:
                            p.value === "default"
                              ? `var(--chart-default-${i + 1})`
                              : `var(--chart-${p.value}-${i + 1})`,
                        }}
                      />
                    ))}
                  </span>
                  <span>{i18n.t(p.label)}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:canvas.height")}</label>
            <Segmented
              label={i18n.t("editor:canvas.height")}
              value={config.height}
              options={HEIGHTS}
              onChange={(v) => update({ height: v })}
            />
          </div>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:chart.valueLabels")}</label>
            <Segmented
              label={i18n.t("editor:chart.valueLabels")}
              value={config.valueLabels}
              options={VALUE_LABELS}
              onChange={(v) => update({ valueLabels: v })}
            />
          </div>
          <div className={style.grid_item}>
            <label>{i18n.t("editor:panel.width")}</label>
            <select
              value={config.width ?? 100}
              onChange={(e) => update({ width: parseInt(e.target.value, 10) })}
              aria-label={i18n.t("editor:panel.width")}
            >
              {WIDTH_OPTIONS.map((w) => (
                <option key={w} value={w}>
                  {w}%
                </option>
              ))}
            </select>
          </div>
          {!isPie && (
            <div className={style.chart_range_row}>
              <label>{i18n.t("editor:chart.range")}</label>
              <input
                type="number"
                placeholder={i18n.t("editor:chart.auto")}
                value={config.min ?? ""}
                onChange={(e) =>
                  update({
                    min:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
                aria-label={i18n.t("editor:chart.axisMin")}
              />
              <span>~</span>
              <input
                type="number"
                placeholder={i18n.t("editor:chart.auto")}
                value={config.max ?? ""}
                onChange={(e) =>
                  update({
                    max:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
                aria-label={i18n.t("editor:chart.axisMax")}
              />
            </div>
          )}
          <div className={style.grid_item}>
            <label>{i18n.t("editor:chart.unit")}</label>
            <input
              type="text"
              value={config.unit ?? ""}
              placeholder={i18n.t("editor:chart.unitPh")}
              maxLength={6}
              onChange={(e) => update({ unit: e.target.value })}
              aria-label={i18n.t("editor:chart.unitAria")}
            />
          </div>
          <div className={style.chart_checks}>
            <label>
              <input
                type="checkbox"
                checked={config.showLegend}
                onChange={(e) => update({ showLegend: e.target.checked })}
              />
              {i18n.t("editor:chart.legend")}
            </label>
            {!isPie && (
              <label>
                <input
                  type="checkbox"
                  checked={config.showGrid}
                  onChange={(e) => update({ showGrid: e.target.checked })}
                />
                {i18n.t("editor:chart.grid")}
              </label>
            )}
            {canSmooth && (
              <label>
                <input
                  type="checkbox"
                  checked={config.smooth}
                  onChange={(e) => update({ smooth: e.target.checked })}
                />
                {i18n.t("editor:chart.smooth")}
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={config.showTable}
                onChange={(e) => update({ showTable: e.target.checked })}
              />
              {i18n.t("editor:chart.tableBelow")}
            </label>
          </div>
        </SubSection>
      </div>
    </div>
  );
};

export default ChartPanel;
