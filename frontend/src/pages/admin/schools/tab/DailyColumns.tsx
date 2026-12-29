import { useState } from "react";
import { formatDate } from "./dashboardFormat";
import style from "./dailyColumns.module.scss";

export type TDailyColumn = {
  /** 「YYYY-MM-DD」 */
  date: string;
  value: number;
  /** 이 날을 고르면 위에 보이는 글 */
  text: string;
};

/** 날짜는 칸 너비와 관계없이 이만큼만 적는다. 30일을 다 적으면 휴대폰에서 글자가 꺾인다. */
const MAX_LABELS = 5;

/** 날짜를 적을 자리: 첫날과 마지막 날, 그 사이는 고르게. */
export const labelledDays = (count: number, max = MAX_LABELS): number[] => {
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  return Array.from({ length: max }, (_, i) => Math.round((i * (count - 1)) / (max - 1)));
};

/**
 * 날마다의 막대. 수는 칸마다 적지 않고 고른 날 하나를 위에 다 적는다(처음에는 가장 많은 날).
 */
const DailyColumns = ({ days, label, tone }: { days: TDailyColumn[]; label: string; tone?: "ai" }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...days.map((day) => day.value), 1);
  const busiest = days.reduce((best, day) => (day.value > best.value ? day : best), days[0]);
  const shown = days.find((day) => day.date === picked) || busiest;
  if (!shown) return null;

  return (
    <div className={`${style.chart} ${tone === "ai" ? style.ai : ""}`} role="group" aria-label={label}>
      <p className={style.shown} aria-live="polite">
        {shown.text}
      </p>
      <div className={style.columns}>
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            className={style.column}
            aria-pressed={day.date === shown.date}
            aria-label={day.text}
            title={day.text}
            onClick={() => setPicked(day.date)}
          >
            <span style={{ height: `${day.value > 0 ? Math.max((day.value / max) * 100, 3) : 0}%` }} />
          </button>
        ))}
      </div>
      <div className={style.dates} aria-hidden>
        {labelledDays(days.length).map((at) => (
          <span key={days[at].date} style={{ left: `${((at + 0.5) / days.length) * 100}%` }}>
            {formatDate(days[at].date)}
          </span>
        ))}
      </div>
    </div>
  );
};

export default DailyColumns;
