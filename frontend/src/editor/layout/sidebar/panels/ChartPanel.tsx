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
import {
  listDataSources,
  useDataSourceCatalog,
} from "../../../functions/useDataSourceCatalog";
import SubSection from "../SubSection";

const CHART_TYPES: { type: ChartType; label: string }[] = [
  { type: "bar", label: "세로 막대" },
  { type: "barHorizontal", label: "가로 막대" },
  { type: "barStacked", label: "누적 막대" },
  { type: "line", label: "꺾은선" },
  { type: "area", label: "영역" },
  { type: "pie", label: "원" },
  { type: "donut", label: "도넛" },
  { type: "radar", label: "방사형" },
];

const AGGREGATES: { value: ChartAggregate; label: string }[] = [
  { value: "avg", label: "평균" },
  { value: "sum", label: "합계" },
  { value: "max", label: "최댓값" },
  { value: "min", label: "최솟값" },
  { value: "count", label: "개수" },
];

const SORTS: { value: ChartSort; label: string }[] = [
  { value: "original", label: "데이터 순서" },
  { value: "label", label: "항목 이름순" },
  { value: "valueDesc", label: "값 큰 순" },
  { value: "valueAsc", label: "값 작은 순" },
];

const PALETTES: { value: ChartPalette; label: string; steps: number }[] = [
  { value: "default", label: "여러 색", steps: 4 },
  { value: "blue", label: "파랑 계열", steps: 4 },
  { value: "gray", label: "흑백", steps: 4 },
];

const HEIGHTS: { value: ChartHeight; label: string }[] = [
  { value: "small", label: "작게" },
  { value: "medium", label: "보통" },
  { value: "large", label: "크게" },
];

const VALUE_LABELS: { value: ChartValueLabels; label: string }[] = [
  { value: "none", label: "없음" },
  { value: "auto", label: "주요 값" },
  { value: "all", label: "모두" },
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
  options: { value: T; label: string }[];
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
          {o.label}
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
        <SubSection label="그래프 종류">
          <div
            className={style.chart_type_grid}
            role="radiogroup"
            aria-label="그래프 종류"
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
                <span>{t.label}</span>
              </button>
            ))}
          </div>
        </SubSection>

        <SubSection label="데이터">
          <div className={style.grid_item}>
            <label>출처</label>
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
              aria-label="데이터 출처"
            >
              <option value="">선택</option>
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
                ? "조각"
                : config.chartType === "radar"
                ? "꼭짓점"
                : "항목"}
            </label>
            {fieldSelect(
              config.categoryField,
              (v) => update({ categoryField: v }),
              "선택 (예: 과목)",
              "항목으로 쓸 필드"
            )}
          </div>
          {seriesRows.slice(0, maxSeries).map((s, i) => (
            <div key={i} className={style.chart_series_row}>
              <label>{i === 0 ? "값" : ""}</label>
              {fieldSelect(
                s.field,
                (v) => setSeries(i, { field: v }),
                "선택 (예: 1학기/점수)",
                `값 ${i + 1}로 쓸 필드`
              )}
              {seriesRows.length > 1 ? (
                <button
                  type="button"
                  className={style.chart_icon_button}
                  aria-label={`값 ${i + 1} 빼기`}
                  title="빼기"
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
                  placeholder={`이름 (기본: ${s.field})`}
                  value={s.label ?? ""}
                  onChange={(e) => setSeries(i, { label: e.target.value })}
                  aria-label={`값 ${i + 1} 이름`}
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
              + 값 추가 (최대 {maxSeries}개)
            </button>
          )}
          <div className={style.grid_item}>
            <label>계산</label>
            <select
              value={config.aggregate}
              onChange={(e) =>
                update({ aggregate: e.target.value as ChartAggregate })
              }
              aria-label="같은 항목끼리 합치는 방법"
              title="같은 항목이 여러 줄이면 이렇게 합칩니다"
            >
              {AGGREGATES.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </select>
          </div>
          <div className={style.grid_item}>
            <label>정렬</label>
            <select
              value={config.sort}
              onChange={(e) => update({ sort: e.target.value as ChartSort })}
              aria-label="항목 정렬"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {config.filters.map((f, i) => (
            <div key={f.key} className={style.chart_filter_row}>
              <label>{i === 0 ? "조건" : "그리고"}</label>
              {fieldSelect(
                f.by,
                (v) => setFilter(i, { by: v }),
                "필드",
                `조건 ${i + 1} 필드`
              )}
              <select
                value={f.operator}
                onChange={(e) =>
                  setFilter(i, {
                    operator: e.target.value as FilterConfig["operator"],
                  })
                }
                aria-label={`조건 ${i + 1} 방식`}
              >
                {FILTER_OPERATOR_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={style.chart_icon_button}
                aria-label={`조건 ${i + 1} 빼기`}
                title="빼기"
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
                  placeholder="값 (예: 수학)"
                  value={f.value}
                  onChange={(e) => setFilter(i, { value: e.target.value })}
                  aria-label={`조건 ${i + 1} 값`}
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
            + 조건 추가
          </button>
        </SubSection>

        <SubSection label="모양">
          <div className={style.grid_item}>
            <label>제목</label>
            <input
              type="text"
              value={config.title ?? ""}
              placeholder="예: 학기별 성적"
              onChange={(e) => update({ title: e.target.value })}
              aria-label="그래프 제목"
            />
          </div>
          <div className={style.grid_item}>
            <label>색</label>
            <div
              className={style.chart_palette_row}
              role="radiogroup"
              aria-label="색"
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
                  title={p.label}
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
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>
          <div className={style.grid_item}>
            <label>높이</label>
            <Segmented
              label="높이"
              value={config.height}
              options={HEIGHTS}
              onChange={(v) => update({ height: v })}
            />
          </div>
          <div className={style.grid_item}>
            <label>값 표시</label>
            <Segmented
              label="값 표시"
              value={config.valueLabels}
              options={VALUE_LABELS}
              onChange={(v) => update({ valueLabels: v })}
            />
          </div>
          <div className={style.grid_item}>
            <label>너비</label>
            <select
              value={config.width ?? 100}
              onChange={(e) => update({ width: parseInt(e.target.value, 10) })}
              aria-label="너비"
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
              <label>범위</label>
              <input
                type="number"
                placeholder="자동"
                value={config.min ?? ""}
                onChange={(e) =>
                  update({
                    min:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
                aria-label="값 축 최솟값"
              />
              <span>~</span>
              <input
                type="number"
                placeholder="자동"
                value={config.max ?? ""}
                onChange={(e) =>
                  update({
                    max:
                      e.target.value === ""
                        ? undefined
                        : Number(e.target.value),
                  })
                }
                aria-label="값 축 최댓값"
              />
            </div>
          )}
          <div className={style.grid_item}>
            <label>단위</label>
            <input
              type="text"
              value={config.unit ?? ""}
              placeholder="예: 점"
              maxLength={6}
              onChange={(e) => update({ unit: e.target.value })}
              aria-label="값 단위"
            />
          </div>
          <div className={style.chart_checks}>
            <label>
              <input
                type="checkbox"
                checked={config.showLegend}
                onChange={(e) => update({ showLegend: e.target.checked })}
              />
              범례
            </label>
            {!isPie && (
              <label>
                <input
                  type="checkbox"
                  checked={config.showGrid}
                  onChange={(e) => update({ showGrid: e.target.checked })}
                />
                눈금선
              </label>
            )}
            {canSmooth && (
              <label>
                <input
                  type="checkbox"
                  checked={config.smooth}
                  onChange={(e) => update({ smooth: e.target.checked })}
                />
                부드러운 선
              </label>
            )}
            <label>
              <input
                type="checkbox"
                checked={config.showTable}
                onChange={(e) => update({ showTable: e.target.checked })}
              />
              아래에 표
            </label>
          </div>
        </SubSection>
      </div>
    </div>
  );
};

export default ChartPanel;
