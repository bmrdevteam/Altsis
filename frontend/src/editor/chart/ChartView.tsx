import i18n from "i18n";
import React, { useLayoutEffect, useRef, useState } from "react";
import style from "../editor.module.scss";
import { ChartBlockData, ChartHeight } from "../types";
import {
  ChartData,
  foldForPie,
  formatChartValue,
  PALETTE_SIZE,
} from "../functions/chartData";
import { seriesColor } from "./chartGeometry";
import { ChartHover } from "./chartShared";
import CartesianChart from "./CartesianChart";
import PieChart from "./PieChart";
import RadarChart from "./RadarChart";

export const CHART_HEIGHTS: Record<ChartHeight, number> = {
  small: 200,
  medium: 280,
  large: 360,
};

const FALLBACK_WIDTH = 600;

type Props = {
  data: ChartData;
  config: ChartBlockData;
  /** Shown instead of the chart when there is nothing to draw */
  emptyMessage?: string;
};

/**
 * One chart with its title, legend, hover tooltip and table of numbers.
 * The SVG is drawn at the measured width and scales with the box (print).
 */
const ChartView = ({ data, config, emptyMessage }: Props) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<ChartHover | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setWidth((prev) => (Math.abs(prev - w) > 1 ? w : prev));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const isPie = config.chartType === "pie" || config.chartType === "donut";
  const shown = isPie ? foldForPie(data, PALETTE_SIZE[config.palette]) : data;
  const height = CHART_HEIGHTS[config.height] ?? CHART_HEIGHTS.medium;
  const drawWidth = width || FALLBACK_WIDTH;
  const empty =
    shown.categories.length === 0 ||
    shown.series.every((s) => s.values.every((v) => v === null));

  // Legend: always for 2+ series; pies name their slices.
  const legendItems = isPie
    ? shown.categories.map((c, i) => ({
        label: c,
        color: seriesColor(config.palette, i, shown.categories.length),
      }))
    : shown.series.length > 1
    ? shown.series.map((s, i) => ({
        label: s.label,
        color: seriesColor(config.palette, i, shown.series.length),
      }))
    : [];

  const body = () => {
    const props = {
      data: shown,
      config,
      width: drawWidth,
      height,
      onHover: setHover,
    };
    if (isPie) return <PieChart {...props} />;
    if (config.chartType === "radar") return <RadarChart {...props} />;
    return <CartesianChart {...props} />;
  };

  const title = config.title?.trim();
  const description = title || shown.series.map((s) => s.label).join(", ");

  return (
    <div className={style.chart}>
      {title && <div className={style.chart_title}>{title}</div>}
      {config.showLegend && legendItems.length > 0 && !empty && (
        <div className={style.chart_legend}>
          {legendItems.map((item) => (
            <span key={item.label} className={style.chart_legend_item}>
              <span
                className={style.chart_swatch}
                style={{ backgroundColor: item.color }}
              />
              {item.label}
            </span>
          ))}
        </div>
      )}
      <div ref={boxRef} className={style.chart_box}>
        {empty ? (
          <div className={style.chart_empty} style={{ height: height / 2 }}>
            {emptyMessage ?? i18n.t("editor:chart.empty")}
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${drawWidth} ${height}`}
            className={style.chart_svg}
            role="img"
            aria-label={i18n.t("editor:chart.aria", { description })}
            onMouseLeave={() => setHover(null)}
          >
            {body()}
          </svg>
        )}
        {hover && !empty && (
          <div
            className={style.chart_tooltip}
            style={{
              left: `${(hover.x / drawWidth) * 100}%`,
              top: `${(hover.y / height) * 100}%`,
            }}
          >
            <div className={style.chart_tooltip_title}>{hover.title}</div>
            {hover.rows.map((row, i) => (
              <div key={i} className={style.chart_tooltip_row}>
                {row.color ? (
                  <span
                    className={style.chart_swatch}
                    style={{ backgroundColor: row.color }}
                  />
                ) : (
                  <span className={style.chart_swatch_blank} />
                )}
                <span>{row.label}</span>
                <span className={style.chart_tooltip_value}>{row.value}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      {!empty && (
        <table
          className={`${style.chart_table} ${
            config.showTable ? "" : style.chart_sr_only
          }`}
        >
          <thead>
            <tr>
              <th>{config.categoryField || i18n.t("editor:chart.category")}</th>
              {shown.series.map((s) => (
                <th key={s.field}>{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.categories.map((c, i) => (
              <tr key={`${c}-${i}`}>
                <td>{c}</td>
                {shown.series.map((s) => (
                  <td key={s.field}>
                    {formatChartValue(s.values[i], config.unit)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default ChartView;
