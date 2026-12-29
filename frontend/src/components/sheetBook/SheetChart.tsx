import { useTranslation } from "react-i18next";
import type { TChartKind } from "./book";
import { colorAt, TChartData, ticksOf } from "./chart";

type Props = { kind: TChartKind; title: string; data: TChartData; width: number; height: number };
type TBox = { x: number; y: number; width: number; height: number };

const FONT = 12;
const GAP = 10;
const LEAST_SHARE = 0.05;

const numberText = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 4 });
/** 화면에 그리지 않고 어림한 글의 너비. 한글은 글자 크기만큼, 나머지는 그 절반쯤이다 */
const widthOf = (text: string) => Array.from(text).reduce((sum, letter) => sum + (letter.charCodeAt(0) > 0x2e7f ? FONT : FONT * 0.58), 0);
const cut = (text: string, room: number) => {
  if (widthOf(text) <= room) return text;
  const letters = Array.from(text);
  while (letters.length && widthOf(letters.join("")) > room - FONT) letters.pop();
  return letters.length ? `${letters.join("")}…` : "";
};

/** 차트 하나. 시트 편집기와 읽는 화면, 인쇄가 함께 쓴다. 글자색은 놓인 곳의 색(currentColor)이다. */
const SheetChart = ({ kind, title, data, width, height }: Props) => {
  const { t } = useTranslation("editor");
  const isRound = kind === "pie" || kind === "doughnut";
  const isEmpty = !data.series.some(({ values }) => values.some((value) => value !== null));
  const keys = isRound ? data.categories.map((name, i) => ({ name, color: colorAt(i) })) : data.series.map(({ name, color }, i) => ({ name, color: color ?? colorAt(i) }));
  const named = isRound || data.series.length > 1 ? keys.filter(({ name }) => name) : [];

  /** 범례의 줄 나누기 */
  const legend: { name: string; color: string; x: number }[][] = [];
  let used = Infinity;
  for (const { name, color } of named) {
    const label = cut(name, width / 2);
    const size = widthOf(label) + 26;
    if (used + size > width - GAP * 2) {
      legend.push([]);
      used = 0;
    }
    legend[legend.length - 1].push({ name: label, color, x: used });
    used += size;
  }
  const lines = legend.slice(0, Math.max(1, Math.floor(height / 80)));
  const top = title ? 34 : GAP;
  const bottom = height - GAP - lines.length * 18;
  const box: TBox = { x: GAP, y: top, width: width - GAP * 2, height: Math.max(20, bottom - top) };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" role="img" aria-label={title || t(`sheet.charts.${kind}`)} fontSize={FONT} fill="currentColor" style={{ display: "block" }}>
      {title && (
        <text x={width / 2} y={23} textAnchor="middle" fontSize={15} fontWeight={600}>
          {cut(title, (width - GAP * 2) * 0.8)}
        </text>
      )}
      {isEmpty ? (
        <text x={width / 2} y={height / 2} textAnchor="middle" opacity={0.6}>
          {t("sheet.chartEmpty")}
        </text>
      ) : isRound ? (
        <Round data={data} box={box} hole={kind === "doughnut"} />
      ) : (
        <Axes kind={kind} data={data} box={box} />
      )}
      {lines.map((line, row) => {
        const last = line[line.length - 1];
        const from = (width - (last.x + widthOf(last.name) + 16)) / 2;
        return line.map(({ name, color, x }, i) => (
          <g key={`${row}:${i}`} transform={`translate(${from + x} ${bottom + 14 + row * 18})`}>
            <rect y={-9} width={10} height={10} rx={2} fill={color} />
            <text x={15}>{name}</text>
          </g>
        ));
      })}
    </svg>
  );
};

/** 값 축과 항목 축이 있는 차트 */
const Axes = ({ kind, data: { categories, series }, box }: { kind: TChartKind; data: TChartData; box: TBox }) => {
  const isSide = kind === "barSide";
  const isStacked = kind === "barStacked";
  const values = isStacked
    ? categories.flatMap((_, i) => [1, -1].map((sign) => series.reduce((sum, one) => sum + Math.max(0, sign * (one.values[i] ?? 0)), 0) * sign))
    : series.flatMap((one) => one.values.filter((value): value is number => value !== null));
  const ticks = ticksOf(values, isSide ? Math.max(2, Math.min(6, Math.floor(box.width / 80))) : Math.max(2, Math.min(6, Math.floor(box.height / 34))));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];

  const sideRoom = isSide ? Math.min(box.width * 0.35, Math.max(...categories.map(widthOf)) + 8) : Math.max(...ticks.map((tick) => widthOf(numberText(tick)))) + 8;
  const plot: TBox = { x: box.x + sideRoom, y: box.y + 4, width: Math.max(10, box.width - sideRoom - (isSide ? 14 : 0)), height: Math.max(10, box.height - 24) };
  const along = isSide ? plot.height : plot.width;
  const step = along / Math.max(1, categories.length);
  /** 값의 자리 */
  const at = (value: number) => (isSide ? plot.x + ((value - low) / (high - low)) * plot.width : plot.y + plot.height - ((value - low) / (high - low)) * plot.height);
  const middle = (i: number) => (isSide ? plot.y : plot.x) + step * (i + 0.5);
  const every = isSide ? Math.ceil(16 / step) : Math.ceil(Math.min(70, Math.max(...categories.map(widthOf)) + 6) / step);
  const thick = (step * 0.7) / (isStacked ? 1 : series.length);
  const colors = series.map(({ color }, i) => color ?? colorAt(i));
  const hint = (s: number, i: number) => <title>{[series[s].name, categories[i], numberText(series[s].values[i] ?? 0)].filter(Boolean).join(" · ")}</title>;

  const bars = () => {
    const ups = categories.map(() => 0);
    const downs = categories.map(() => 0);
    return series.flatMap((one, s) =>
      one.values.map((value, i) => {
        if (value === null) return null;
        const held = value < 0 ? downs : ups;
        const from = isStacked ? held[i] : 0;
        held[i] = from + value;
        const [a, b] = [at(from), at(from + value)];
        const side = middle(i) - step * 0.35 + (isStacked ? 0 : thick * s);
        const [start, length] = [Math.min(a, b), Math.abs(a - b)];
        return (
          <rect key={`${s}:${i}`} fill={colors[s]} {...(isSide ? { x: start, y: side, width: length, height: thick } : { x: side, y: start, width: thick, height: length })}>
            {hint(s, i)}
          </rect>
        );
      }),
    );
  };
  const curves = () =>
    series.map((one, s) => {
      /** 빈 칸에서 끊는다 */
      const runs: [number, number][][] = [[]];
      one.values.forEach((value, i) => (value === null ? runs.push([]) : runs[runs.length - 1].push([middle(i), at(value)])));
      const path = (points: [number, number][]) => points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");
      return (
        <g key={s}>
          {runs.filter(({ length }) => length).map((points, i) => (
            <g key={i}>
              {kind === "area" && <path d={`${path(points)}L${points[points.length - 1][0]} ${at(0)}L${points[0][0]} ${at(0)}Z`} fill={colors[s]} fillOpacity={0.35} />}
              <path d={path(points)} fill="none" stroke={colors[s]} strokeWidth={2.25} strokeLinejoin="round" />
            </g>
          ))}
          {step > 8 &&
            one.values.map((value, i) =>
              value === null ? null : (
                <circle key={i} cx={middle(i)} cy={at(value)} r={3} fill={colors[s]}>
                  {hint(s, i)}
                </circle>
              ),
            )}
        </g>
      );
    });

  return (
    <>
      {ticks.map((tick) => (
        <g key={tick}>
          <line {...(isSide ? { x1: at(tick), x2: at(tick), y1: plot.y, y2: plot.y + plot.height } : { x1: plot.x, x2: plot.x + plot.width, y1: at(tick), y2: at(tick) })} stroke="currentColor" strokeOpacity={tick === 0 ? 0.55 : 0.15} />
          <text {...(isSide ? { x: at(tick), y: plot.y + plot.height + 16, textAnchor: "middle" } : { x: plot.x - 6, y: at(tick) + 4, textAnchor: "end" })}>{numberText(tick)}</text>
        </g>
      ))}
      {kind === "line" || kind === "area" ? curves() : bars()}
      {categories.map((name, i) =>
        i % every ? null : (
          <text key={i} {...(isSide ? { x: plot.x - 6, y: middle(i) + 4, textAnchor: "end" } : { x: middle(i), y: plot.y + plot.height + 16, textAnchor: "middle" })}>
            {cut(name, isSide ? sideRoom - 8 : step * every - 4)}
          </text>
        ),
      )}
    </>
  );
};

/** 원과 도넛: 첫 계열의 몫 */
const Round = ({ data: { categories, series }, box, hole }: { data: TChartData; box: TBox; hole: boolean }) => {
  const values = series[0].values.map((value) => Math.max(0, value ?? 0));
  const total = values.reduce((sum, value) => sum + value, 0);
  const radius = Math.max(8, Math.min(box.width, box.height) / 2 - 2);
  const inner = hole ? radius * 0.55 : 0;
  const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
  const point = (share: number, r: number) => `${(cx + r * Math.sin(share * 2 * Math.PI)).toFixed(2)} ${(cy - r * Math.cos(share * 2 * Math.PI)).toFixed(2)}`;
  let from = 0;
  return (
    <>
      {values.map((value, i) => {
        if (!value || !total) return null;
        const share = value / total;
        const start = from;
        from += share;
        // 한 바퀴를 다 도는 호는 시작과 끝이 같아 그려지지 않는다
        const end = start + Math.min(share, 0.99999);
        const big = end - start > 0.5 ? 1 : 0;
        const [lx, ly] = point(start + share / 2, inner ? (radius + inner) / 2 : radius * 0.65).split(" ").map(Number);
        const arc = `M${point(start, radius)}A${radius} ${radius} 0 ${big} 1 ${point(end, radius)}`;
        return (
          <g key={i}>
            <path d={inner ? `${arc}L${point(end, inner)}A${inner} ${inner} 0 ${big} 0 ${point(start, inner)}Z` : `${arc}L${cx} ${cy}Z`} fill={colorAt(i)} stroke="white" strokeWidth={share < 1 ? 1 : 0}>
              <title>{`${categories[i]} · ${numberText(value)}`}</title>
            </path>
            {share >= LEAST_SHARE && (
              <text x={lx} y={ly + 4} textAnchor="middle" fill="white" fontWeight={600} pointerEvents="none">
                {Math.round(share * 100)}%
              </text>
            )}
          </g>
        );
      })}
    </>
  );
};

export default SheetChart;
