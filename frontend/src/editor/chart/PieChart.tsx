import i18n from "i18n";
import React, { useState } from "react";
import style from "../editor.module.scss";
import { formatChartValue } from "../functions/chartData";
import {
  arcPath,
  insideLabelColor,
  polar,
  seriesColor,
  textWidth,
} from "./chartGeometry";
import { ChartBodyProps, FONT_SIZE } from "./chartShared";

const SLICE_GAP = 2; // surface-colored gap between slices
const MIN_LABEL_SHARE = 0.06; // smaller slices keep their value in tooltip/table

/**
 * Pie / donut of the first series. The data arrives folded (see foldForPie)
 * so there are never more slices than palette colors.
 */
const PieChart = ({ data, config, width, height, onHover }: ChartBodyProps) => {
  const [hover, setHover] = useState<number | null>(null);
  const values = data.series[0]?.values ?? [];
  const total = values.reduce<number>((a, v) => a + (v ?? 0), 0);
  if (total <= 0) return null;

  const donut = config.chartType === "donut";
  const cx = width / 2;
  const cy = height / 2;
  const outer = Math.max(10, Math.min(width, height) / 2 - 6);
  const inner = donut ? outer * 0.6 : 0;
  const unit = config.unit;
  const count = data.categories.length;

  let angle = 0;
  const slices = data.categories.map((c, i) => {
    const v = values[i] ?? 0;
    const share = v / total;
    const start = angle;
    const end = angle + share * Math.PI * 2;
    angle = end;
    return { c, i, v, share, start, end };
  });

  const labelText = (s: (typeof slices)[number]) => {
    const pct = `${Math.round(s.share * 100)}%`;
    return config.valueLabels === "all"
      ? `${formatChartValue(s.v, unit)} (${pct})`
      : pct;
  };

  return (
    <g>
      {slices.map((s) => {
        const mid = (s.start + s.end) / 2;
        const at = polar(cx, cy, outer * 0.8, mid);
        return (
          <path
            key={`slice-${s.i}`}
            d={arcPath(cx, cy, outer, inner, s.start, s.end)}
            fill={seriesColor(config.palette, s.i, count)}
            stroke="var(--background-color)"
            strokeWidth={count > 1 ? SLICE_GAP : 0}
            className={
              hover !== null && hover !== s.i ? style.chart_dim : undefined
            }
            onMouseEnter={() => {
              setHover(s.i);
              onHover({
                x: at.x,
                y: at.y,
                title: s.c,
                rows: [
                  {
                    color: seriesColor(config.palette, s.i, count),
                    label: data.series[0].label,
                    value: `${formatChartValue(s.v, unit)} · ${Math.round(
                      s.share * 100
                    )}%`,
                  },
                ],
              });
            }}
            onMouseLeave={() => {
              setHover(null);
              onHover(null);
            }}
          />
        );
      })}
      {config.valueLabels !== "none" &&
        slices.map((s) => {
          if (s.share < MIN_LABEL_SHARE) return null;
          const text = labelText(s);
          const radius = donut ? (outer + inner) / 2 : outer * 0.62;
          const at = polar(cx, cy, radius, (s.start + s.end) / 2);
          // skip when the label would not fit inside its slice
          const arcLen = (s.end - s.start) * radius;
          const ring = donut ? outer - inner : outer;
          if (
            textWidth(text) + 6 > Math.max(arcLen, 0) * 1.4 ||
            ring < FONT_SIZE + 6
          ) {
            return null;
          }
          return (
            <text
              key={`sl-${s.i}`}
              x={at.x}
              y={at.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className={style.chart_value_inside}
              fill={insideLabelColor(config.palette, s.i, count)}
              pointerEvents="none"
            >
              {text}
            </text>
          );
        })}
      {donut &&
        (config.aggregate === "sum" || config.aggregate === "count") && (
          <g pointerEvents="none">
            <text
              x={cx}
              y={cy - 2}
              textAnchor="middle"
              className={style.chart_center_value}
            >
              {formatChartValue(total, unit)}
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className={style.chart_tick}
            >
              {i18n.t("editor:chart.total")}
            </text>
          </g>
        )}
    </g>
  );
};

export default PieChart;
