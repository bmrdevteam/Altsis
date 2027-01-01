import i18n from "i18n";
import React, { useState } from "react";
import style from "../editor.module.scss";
import { axisSettings, formatChartValue, valueDomain } from "../functions/chartData";
import {
  barPath, fitLabel,
  insideLabelColor,
  labelStride,
  linePath,
  Point,
  segmentsOf,
  seriesColor,
  textWidth,
} from "./chartGeometry";
import { ChartBodyProps, FONT_SIZE, LABEL_GAP } from "./chartShared";

const BAR_MAX = 24; // bars never fill the band; leftover is air
const BAR_GAP = 2; // surface gap between touching bars / stack segments
const MARKER_R = 4;
const MAX_MARKED_POINTS = 12;

/**
 * Charts with one value axis: vertical/horizontal/stacked bars, lines, areas.
 * All series share the same axis (never two scales).
 */
const CartesianChart = ({
  data,
  config,
  width,
  height,
  onHover,
}: ChartBodyProps) => {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const type = config.chartType;
  const horizontal = type === "barHorizontal";
  const stacked = type === "barStacked";
  const isBar = type === "bar" || horizontal || stacked;
  const isArea = type === "area";
  const { categories, series } = data;
  const n = categories.length;
  const unit = config.unit;

  const domain = valueDomain(data, {
    stacked,
    includeZero: isBar || isArea,
    ...axisSettings(config),
  });
  const tickLabels = domain.ticks.map((t) => formatChartValue(t));
  const showValues = config.valueLabels !== "none";

  // ----- layout -----
  const top = showValues && !horizontal ? 18 : 10;
  const right = horizontal && showValues ? 44 : 12;
  let left: number;
  let bottom: number;
  if (horizontal) {
    const longest = Math.max(...categories.map((c) => textWidth(c)), 0);
    left = Math.min(Math.max(40, longest + 10), width * 0.35);
    bottom = 22;
  } else {
    left = Math.max(...tickLabels.map((t) => textWidth(t)), 0) + 12;
    bottom = 24;
  }
  const plotW = Math.max(10, width - left - right);
  const plotH = Math.max(10, height - top - bottom);
  const bandLen = (horizontal ? plotH : plotW) / Math.max(1, n);

  // value -> coordinate along the value axis
  const span = domain.max - domain.min || 1;
  const clamp = (v: number) => Math.min(domain.max, Math.max(domain.min, v));
  const valuePos = (v: number) =>
    horizontal
      ? left + ((clamp(v) - domain.min) / span) * plotW
      : top + plotH * (1 - (clamp(v) - domain.min) / span);
  const baseline = valuePos(Math.min(domain.max, Math.max(domain.min, 0)));
  const bandStart = (i: number) => (horizontal ? top : left) + i * bandLen;
  const bandCenter = (i: number) => bandStart(i) + bandLen / 2;

  const color = (si: number) => seriesColor(config.palette, si, series.length);

  const tooltipFor = (i: number, only?: number) => {
    const rows = series
      .map((s, si) => ({ s, si }))
      .filter(({ si }) => only === undefined || si === only)
      .map(({ s, si }) => ({
        color: color(si),
        label: s.label,
        value: formatChartValue(s.values[i], unit),
      }));
    if (stacked && only === undefined) {
      const total = series.reduce((a, s) => a + (s.values[i] ?? 0), 0);
      rows.push({
        color: "",
        label: i18n.t("editor:chart.total"),
        value: formatChartValue(total, unit),
      });
    }
    return rows;
  };

  const showHover = (i: number, at: Point, only?: number) => {
    setHoverIndex(i);
    onHover({
      x: at.x,
      y: at.y,
      title: categories[i],
      rows: tooltipFor(i, only),
    });
  };
  const clearHover = () => {
    setHoverIndex(null);
    onHover(null);
  };

  // ----- axes and grid -----
  const grid = domain.ticks.map((t, ti) => {
    const p = valuePos(t);
    return (
      <g key={`tick-${ti}`}>
        {config.showGrid && (
          <line
            x1={horizontal ? p : left}
            x2={horizontal ? p : left + plotW}
            y1={horizontal ? top : p}
            y2={horizontal ? top + plotH : p}
            className={style.chart_grid}
          />
        )}
        <text
          x={horizontal ? p : left - LABEL_GAP}
          y={horizontal ? top + plotH + 14 : p}
          textAnchor={horizontal ? "middle" : "end"}
          dominantBaseline={horizontal ? "auto" : "middle"}
          className={style.chart_tick}
        >
          {tickLabels[ti]}
        </text>
      </g>
    );
  });

  const stride = horizontal ? 1 : labelStride(bandLen, 28);
  const categoryLabels = categories.map((c, i) => {
    if (i % stride !== 0) return null;
    if (horizontal) {
      return (
        <text
          key={`cat-${i}`}
          x={left - LABEL_GAP}
          y={bandCenter(i)}
          textAnchor="end"
          dominantBaseline="middle"
          className={style.chart_tick}
        >
          {fitLabel(c, left - LABEL_GAP - 2)}
        </text>
      );
    }
    return (
      <text
        key={`cat-${i}`}
        x={bandCenter(i)}
        y={top + plotH + 16}
        textAnchor="middle"
        className={style.chart_tick}
      >
        {fitLabel(c, bandLen * stride - 4)}
      </text>
    );
  });

  const valueText = (
    key: string,
    at: Point,
    value: number | null,
    anchor: "start" | "middle" = "middle"
  ) => (
    <text
      key={key}
      x={at.x}
      y={at.y}
      textAnchor={anchor}
      dominantBaseline={anchor === "start" ? "middle" : "auto"}
      className={style.chart_value}
    >
      {formatChartValue(value, unit)}
    </text>
  );

  // ----- marks -----
  const marks: React.ReactNode[] = [];
  const labels: React.ReactNode[] = [];

  if (isBar && !stacked) {
    const k = series.length;
    const barW = Math.max(
      2,
      Math.min(BAR_MAX, (bandLen * 0.72 - BAR_GAP * (k - 1)) / Math.max(1, k))
    );
    const groupW = barW * k + BAR_GAP * (k - 1);
    series.forEach((s, si) => {
      const peak = Math.max(
        ...s.values.filter((v): v is number => v !== null),
        -Infinity
      );
      s.values.forEach((v, i) => {
        if (v === null) return;
        const along = bandCenter(i) - groupW / 2 + si * (barW + BAR_GAP);
        const end = valuePos(v);
        const d = barPath(horizontal, along, barW, baseline, end);
        const tip = horizontal
          ? { x: end + (v >= 0 ? 4 : -4), y: along + barW / 2 }
          : { x: along + barW / 2, y: end - 4 };
        marks.push(
          <path
            key={`bar-${si}-${i}`}
            d={d}
            fill={color(si)}
            className={
              hoverIndex !== null && hoverIndex !== i
                ? style.chart_dim
                : undefined
            }
            onMouseEnter={() => showHover(i, tip, si)}
            onMouseLeave={clearHover}
          />
        );
        const label =
          config.valueLabels === "all" ||
          (config.valueLabels === "auto" && v === peak);
        if (label) {
          labels.push(
            valueText(`v-${si}-${i}`, tip, v, horizontal ? "start" : "middle")
          );
        }
      });
    });
  }

  if (stacked) {
    const barW = Math.min(BAR_MAX * 1.5, bandLen * 0.6);
    categories.forEach((_c, i) => {
      let pos = 0;
      let neg = 0;
      const x = bandCenter(i) - barW / 2;
      const last = series.reduce(
        (acc, s, si) => ((s.values[i] ?? 0) !== 0 ? si : acc),
        -1
      );
      series.forEach((s, si) => {
        const v = s.values[i];
        if (v === null || v === 0) return;
        const from = v >= 0 ? pos : neg;
        const to = from + v;
        if (v >= 0) pos = to;
        else neg = to;
        let y0 = valuePos(from);
        const y1 = valuePos(to);
        // surface gap between segments (not at the baseline)
        if (from !== 0) y0 += v >= 0 ? -BAR_GAP : BAR_GAP;
        const d =
          si === last
            ? barPath(false, x, barW, y0, y1)
            : `M${x},${y0} L${x},${y1} L${x + barW},${y1} L${x + barW},${y0} Z`;
        marks.push(
          <path
            key={`stk-${si}-${i}`}
            d={d}
            fill={color(si)}
            className={
              hoverIndex !== null && hoverIndex !== i
                ? style.chart_dim
                : undefined
            }
          />
        );
        const segH = Math.abs(y1 - y0);
        const text = formatChartValue(v, unit);
        if (
          config.valueLabels === "all" &&
          segH >= FONT_SIZE + 4 &&
          textWidth(text) + 6 <= barW
        ) {
          labels.push(
            <text
              key={`sv-${si}-${i}`}
              x={x + barW / 2}
              y={(y0 + y1) / 2}
              textAnchor="middle"
              dominantBaseline="middle"
              className={style.chart_value_inside}
              fill={insideLabelColor(config.palette, si, series.length)}
            >
              {text}
            </text>
          );
        }
      });
      if (showValues && pos > 0) {
        labels.push(
          valueText(`tot-${i}`, { x: bandCenter(i), y: valuePos(pos) - 4 }, pos)
        );
      }
      marks.push(
        <rect
          key={`hit-${i}`}
          x={bandStart(i)}
          y={top}
          width={bandLen}
          height={plotH}
          fill="transparent"
          onMouseEnter={() =>
            showHover(i, { x: bandCenter(i), y: valuePos(pos) - 4 })
          }
          onMouseLeave={clearHover}
        />
      );
    });
  }

  if (!isBar) {
    const pointsOf = (si: number) =>
      series[si].values.map((v, i) =>
        v === null ? null : { x: bandCenter(i), y: valuePos(v), v, i }
      );
    series.forEach((_s, si) => {
      const runs = segmentsOf(pointsOf(si));
      runs.forEach((run, ri) => {
        const d = linePath(run, config.smooth);
        if (isArea && run.length > 1) {
          const first = run[0];
          const lastPt = run[run.length - 1];
          marks.push(
            <path
              key={`area-${si}-${ri}`}
              d={`${d} L${lastPt.x},${baseline} L${first.x},${baseline} Z`}
              fill={color(si)}
              className={style.chart_area}
            />
          );
        }
        marks.push(
          <path
            key={`line-${si}-${ri}`}
            d={d}
            stroke={color(si)}
            className={style.chart_line}
          />
        );
      });
    });
    // markers on top of every line
    series.forEach((s, si) => {
      const pts = pointsOf(si);
      const present = pts.filter((p): p is NonNullable<typeof p> => p !== null);
      const lastPoint = present[present.length - 1];
      const many = n > MAX_MARKED_POINTS;
      present.forEach((p) => {
        const isEnd = p === lastPoint || p === present[0];
        if (!many || isEnd || hoverIndex === p.i) {
          marks.push(
            <circle
              key={`dot-${si}-${p.i}`}
              cx={p.x}
              cy={p.y}
              r={MARKER_R}
              fill={color(si)}
              className={style.chart_marker}
            />
          );
        }
        const label =
          config.valueLabels === "all" ||
          (config.valueLabels === "auto" && p === lastPoint);
        if (label) {
          labels.push(
            valueText(`lv-${si}-${p.i}`, { x: p.x, y: p.y - 8 }, s.values[p.i])
          );
        }
      });
    });
    // crosshair + hover bands
    if (hoverIndex !== null) {
      marks.push(
        <line
          key="crosshair"
          x1={bandCenter(hoverIndex)}
          x2={bandCenter(hoverIndex)}
          y1={top}
          y2={top + plotH}
          className={style.chart_crosshair}
        />
      );
    }
    categories.forEach((_c, i) => {
      marks.push(
        <rect
          key={`hit-${i}`}
          x={bandStart(i)}
          y={top}
          width={bandLen}
          height={plotH}
          fill="transparent"
          onMouseEnter={() => {
            const ys = series
              .map((s) => s.values[i])
              .filter((v): v is number => v !== null)
              .map(valuePos);
            showHover(i, {
              x: bandCenter(i),
              y: ys.length ? Math.min(...ys) - 6 : top + plotH / 2,
            });
          }}
          onMouseLeave={clearHover}
        />
      );
    });
  }

  return (
    <g>
      {grid}
      <line
        x1={horizontal ? baseline : left}
        x2={horizontal ? baseline : left + plotW}
        y1={horizontal ? top : baseline}
        y2={horizontal ? top + plotH : baseline}
        className={style.chart_axis}
      />
      {categoryLabels}
      {marks}
      {labels}
    </g>
  );
};

export default CartesianChart;
