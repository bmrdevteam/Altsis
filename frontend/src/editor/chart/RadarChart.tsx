import i18n from "i18n";
import React from "react";
import style from "../editor.module.scss";
import { axisSettings, formatChartValue, valueDomain } from "../functions/chartData";
import { fitLabel, polar, seriesColor, textWidth } from "./chartGeometry";
import { ChartBodyProps, FONT_SIZE } from "./chartShared";

const MARKER_R = 4;

/** Radar: one spoke per category, one polygon per series, shared scale. */
const RadarChart = ({
  data,
  config,
  width,
  height,
  onHover,
}: ChartBodyProps) => {
  const { categories, series } = data;
  const n = categories.length;
  if (n < 3) {
    return (
      <text
        x={width / 2}
        y={height / 2}
        textAnchor="middle"
        className={style.chart_tick}
      >
        {i18n.t("editor:chart.radarMin")}
      </text>
    );
  }

  const domain = valueDomain(data, {
    includeZero: true,
    ...axisSettings(config),
  });
  const longest = Math.max(...categories.map((c) => textWidth(c)), 0);
  const pad = Math.min(longest, width * 0.2) + 12;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(
    20,
    Math.min(width / 2 - pad, height / 2 - FONT_SIZE - 8)
  );
  const span = domain.max - domain.min || 1;
  const r = (v: number) =>
    ((Math.min(domain.max, Math.max(domain.min, v)) - domain.min) / span) *
    radius;
  const angleOf = (i: number) => (i / n) * Math.PI * 2;
  const color = (si: number) => seriesColor(config.palette, si, series.length);
  const unit = config.unit;

  const ringPath = (rr: number) =>
    categories
      .map((_c, i) => {
        const p = polar(cx, cy, rr, angleOf(i));
        return `${i === 0 ? "M" : "L"}${p.x},${p.y}`;
      })
      .join(" ") + " Z";

  return (
    <g>
      {config.showGrid &&
        domain.ticks
          .filter((t) => t > domain.min)
          .map((t, ti) => (
            <path
              key={`ring-${ti}`}
              d={ringPath(r(t))}
              className={style.chart_grid}
              fill="none"
            />
          ))}
      {categories.map((c, i) => {
        const end = polar(cx, cy, radius, angleOf(i));
        const at = polar(cx, cy, radius + 10, angleOf(i));
        const sin = Math.sin(angleOf(i));
        const anchor =
          Math.abs(sin) < 0.2 ? "middle" : sin > 0 ? "start" : "end";
        return (
          <g key={`spoke-${i}`}>
            <line
              x1={cx}
              y1={cy}
              x2={end.x}
              y2={end.y}
              className={style.chart_grid}
            />
            <text
              x={at.x}
              y={at.y}
              textAnchor={anchor}
              dominantBaseline="middle"
              className={style.chart_tick}
            >
              {fitLabel(c, pad - 4)}
            </text>
          </g>
        );
      })}
      {config.showGrid && (
        <text
          x={cx + 6}
          y={cy - radius + 12}
          dominantBaseline="middle"
          className={style.chart_tick}
        >
          {formatChartValue(domain.max)}
        </text>
      )}
      {series.map((s, si) => {
        const pts = s.values.map((v, i) =>
          polar(cx, cy, r(v ?? domain.min), angleOf(i))
        );
        const d =
          pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`).join(" ") +
          " Z";
        return (
          <g key={`poly-${si}`}>
            <path d={d} fill={color(si)} className={style.chart_area} />
            <path d={d} stroke={color(si)} className={style.chart_line} />
            {pts.map((p, i) =>
              s.values[i] === null ? null : (
                <circle
                  key={`rd-${si}-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={MARKER_R}
                  fill={color(si)}
                  className={style.chart_marker}
                />
              )
            )}
            {config.valueLabels === "all" &&
              pts.map((p, i) =>
                s.values[i] === null ? null : (
                  <text
                    key={`rv-${si}-${i}`}
                    x={p.x}
                    y={p.y - 8}
                    textAnchor="middle"
                    className={style.chart_value}
                  >
                    {formatChartValue(s.values[i], unit)}
                  </text>
                )
              )}
          </g>
        );
      })}
      {/* hover targets per spoke, larger than the markers */}
      {categories.map((c, i) => {
        const at = polar(cx, cy, radius * 0.75, angleOf(i));
        return (
          <circle
            key={`rhit-${i}`}
            cx={polar(cx, cy, radius, angleOf(i)).x}
            cy={polar(cx, cy, radius, angleOf(i)).y}
            r={Math.max(14, (Math.PI * radius) / n / 2)}
            fill="transparent"
            onMouseEnter={() => {
              onHover({
                x: at.x,
                y: at.y,
                title: c,
                rows: series.map((s, si) => ({
                  color: color(si),
                  label: s.label,
                  value: formatChartValue(s.values[i], unit),
                })),
              });
            }}
            onMouseLeave={() => {
              onHover(null);
            }}
          />
        );
      })}
    </g>
  );
};

export default RadarChart;
