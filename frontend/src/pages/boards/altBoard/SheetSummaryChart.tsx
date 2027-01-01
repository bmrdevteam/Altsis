/** 「요약」 보기의 차트: 막대·원, 항목의 색 */
import i18n from "i18n";
import { NO_PRINT_CLASS } from "utils/printArea";
import style from "./altBoard.module.scss";
import { TSheetSummaryResult, TSummaryBarItem } from "./sheetSummary";

export type TChartType = "bar" | "pie";

/** 선명한 차트 팔레트 (구글 설문지 계열, SCSS --sheet-chart-N) */
const CHART_COLOR_VARS = [
  "var(--sheet-chart-1)",
  "var(--sheet-chart-2)",
  "var(--sheet-chart-3)",
  "var(--sheet-chart-4)",
  "var(--sheet-chart-5)",
  "var(--sheet-chart-6)",
  "var(--sheet-chart-7)",
  "var(--sheet-chart-8)",
] as const;

const chartColor = (index: number) =>
  CHART_COLOR_VARS[index % CHART_COLOR_VARS.length];

const pctOf = (count: number, total: number) =>
  total > 0 ? Math.round((count / total) * 1000) / 10 : 0;

export const defaultChartType = (bars: TSummaryBarItem[]): TChartType => {
  const nonZero = bars.filter((b) => b.count > 0).length;
  return nonZero >= 1 && nonZero <= 5 ? "pie" : "bar";
};

/** 항목 → 색 차례(barTones) */
type TTones = Record<string, number>;

/** 차트(SheetSummaryView가 chartTypes에 쓰는 열쇠)마다 항목 → 색 차례. 찾거나 걸러도 항목의 색이 바뀌지 않게 거르기 전의 요약에서 정한다. */
export const barTones = (summary: TSheetSummaryResult): Record<string, TTones> => {
  const charts: [string, TSummaryBarItem[] | undefined][] = [
    ["quiz", summary.quiz?.bars],
    ["assessment", summary.assessment?.scoreBars],
  ];
  for (const { fieldId, bars, assessment } of summary.fields) {
    charts.push([`field:${fieldId}`, bars], [`field:${fieldId}:score`, assessment?.scoreBars]);
    for (const group of assessment?.rubricGroups ?? []) charts.push([`field:${fieldId}:rubric:${group.rubricId}`, group.bars]);
  }
  return Object.fromEntries(charts.map(([chart, bars]) => [chart, Object.fromEntries((bars ?? []).map((bar, index) => [bar.key, index]))]));
};

const buildConicGradient = (bars: TSummaryBarItem[], total: number, tones: TTones) => {
  if (total <= 0) return "var(--background-color-2)";
  let acc = 0;
  const parts: string[] = [];
  bars.forEach((bar) => {
    if (bar.count <= 0) return;
    const start = (acc / total) * 360;
    acc += bar.count;
    const end = (acc / total) * 360;
    parts.push(`${chartColor(tones[bar.key] ?? 0)} ${start}deg ${end}deg`);
  });
  return parts.length > 0
    ? `conic-gradient(${parts.join(", ")})`
    : "var(--background-color-2)";
};

export const ChartTypeToggle = ({
  value,
  onChange,
}: {
  value: TChartType;
  onChange: (next: TChartType) => void;
}) => (
  <div
    className={`${style.sheetSummaryChartToggle} ${style.noPrint} ${NO_PRINT_CLASS}`}
    role="group"
    aria-label={i18n.t("forms:summary.chartAria")}
  >
    <button
      type="button"
      className={`${style.sheetSummaryChartToggleBtn} ${
        value === "bar" ? style.sheetSummaryChartToggleBtnActive : ""
      }`}
      aria-pressed={value === "bar"}
      onClick={() => onChange("bar")}
    >
      {i18n.t("forms:summary.bar")}
    </button>
    <button
      type="button"
      className={`${style.sheetSummaryChartToggleBtn} ${
        value === "pie" ? style.sheetSummaryChartToggleBtnActive : ""
      }`}
      aria-pressed={value === "pie"}
      onClick={() => onChange("pie")}
    >
      {i18n.t("forms:summary.pie")}
    </button>
  </div>
);

export const SummaryChart = ({
  bars,
  total,
  chartType,
  tones = {},
}: {
  bars: TSummaryBarItem[];
  total: number;
  chartType: TChartType;
  tones?: TTones;
}) => {
  if (bars.length === 0) {
    return (
      <div className={style.sheetSummaryEmptyHint}>{i18n.t("forms:summary.noValues")}</div>
    );
  }

  const pieBars = bars.filter((b) => b.count > 0);
  const pieTotal = pieBars.reduce((s, b) => s + b.count, 0) || total;

  if (chartType === "pie" && pieTotal > 0) {
    return (
      <div className={style.sheetSummaryPieWrap}>
        <div
          className={style.sheetSummaryPie}
          style={{ background: buildConicGradient(pieBars, pieTotal, tones) }}
          role="img"
          aria-label={pieBars
            .map((b) => `${b.label} ${pctOf(b.count, pieTotal)}%`)
            .join(", ")}
        />
        <ul className={style.sheetSummaryPieLegend}>
          {pieBars.map((bar) => {
            const pct = pctOf(bar.count, pieTotal);
            return (
              <li key={bar.key} className={style.sheetSummaryPieLegendItem}>
                <span
                  className={style.sheetSummaryPieSwatch}
                  style={{ background: chartColor(tones[bar.key] ?? 0) }}
                  aria-hidden
                />
                <span
                  className={style.sheetSummaryPieLegendLabel}
                  title={bar.label}
                >
                  {bar.label}
                </span>
                <span className={style.sheetSummaryPieLegendValue}>
                  {bar.count} ({pct}%)
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    );
  }

  if (chartType === "pie" && pieTotal <= 0) {
    return (
      <div className={style.sheetSummaryEmptyHint}>{i18n.t("forms:summary.noValues")}</div>
    );
  }

  return (
    <div className={style.sheetSummaryBarChart}>
      {bars.map((bar) => {
        const pct = pctOf(bar.count, total);
        const fillWidth = total > 0 ? Math.round((bar.count / total) * 100) : 0; // 전체 중 몫으로 그린다(#2615: 50%가 가득 찬 막대로 보였다)
        return (
          <div key={bar.key} className={style.sheetSummaryBarRow}>
            <div className={style.sheetSummaryBarRowTop}>
              <span className={style.sheetSummaryBarLabel} title={bar.label}>
                <span
                  className={style.sheetSummaryBarSwatch}
                  style={{ background: chartColor(tones[bar.key] ?? 0) }}
                  aria-hidden
                />
                {bar.label}
              </span>
              <span className={style.sheetSummaryBarValue}>
                {bar.count}
                {total > 0 ? ` (${pct}%)` : ""}
              </span>
            </div>
            <div className={style.sheetSummaryBarTrack}>
              <div
                className={style.sheetSummaryBarFill}
                style={{
                  width: `${fillWidth}%`,
                  background: chartColor(tones[bar.key] ?? 0),
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};
