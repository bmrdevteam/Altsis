import React, { useLayoutEffect, useRef, useState } from "react";
import style from "../editor.module.scss";
import { ChartHover } from "./chartShared";

/** 설명 상자의 가운데 자리. 상자가 그래프 밖으로 나가지 않게 안으로 민다. */
export function tooltipCenter(at: number, tooltipWidth: number, boxWidth: number): number {
  const half = tooltipWidth / 2;
  if (tooltipWidth >= boxWidth) return boxWidth / 2;
  return Math.min(boxWidth - half, Math.max(half, at));
}

type Props = {
  hover: ChartHover;
  /** 그린 크기(svg viewBox). hover의 자리가 이 눈금이다 */
  width: number;
  height: number;
};

/** Values at the hovered mark, drawn over the chart box. */
const ChartTooltip = ({ hover, width, height }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState<number | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    const box = el?.parentElement;
    if (!el || !box) return;
    setLeft(tooltipCenter((hover.x / width) * box.clientWidth, el.offsetWidth, box.clientWidth));
  }, [hover, width]);

  return (
    <div
      ref={ref}
      className={style.chart_tooltip}
      style={{
        left: left ?? `${(hover.x / width) * 100}%`,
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
  );
};

export default ChartTooltip;
