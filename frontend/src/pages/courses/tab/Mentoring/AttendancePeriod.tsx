/**
 * 출석 모아보기·내려받기의 기간 고르기: 학기 전체 · 이번 달 · 기간 고르기(시작일~끝일).
 */
import { TPeriod, monthPeriod } from "utils/attendanceReport";
import style from "./attendanceSummary.module.scss";

export type TPeriodKind = "all" | "month" | "custom";

export type TPeriodState = { kind: TPeriodKind; custom: TPeriod };

const LABELS: Record<TPeriodKind, string> = {
  all: "학기 전체",
  month: "이번 달",
  custom: "기간 고르기",
};

export const periodRange = (state: TPeriodState, today: string): TPeriod =>
  state.kind === "month"
    ? monthPeriod(today)
    : state.kind === "custom"
    ? state.custom
    : { from: "", to: "" };

export const periodLabel = (state: TPeriodState, today: string) => {
  if (state.kind !== "custom") return LABELS[state.kind];
  const { from, to } = periodRange(state, today);
  return `${from || "처음"}~${to || "끝"}`;
};

type Props = {
  value: TPeriodState;
  onChange: (next: TPeriodState) => void;
  wide?: boolean;
};

const AttendancePeriod = ({ value, onChange, wide }: Props) => (
  <div className={style.period}>
    <div
      className={`${style.seg} ${wide ? style.wide : ""}`}
      role="group"
      aria-label="기간"
    >
      {(Object.keys(LABELS) as TPeriodKind[]).map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={value.kind === kind}
          onClick={() => onChange({ ...value, kind })}
        >
          {LABELS[kind]}
        </button>
      ))}
    </div>
    {value.kind === "custom" && (
      <div className={style.range}>
        <input
          type="date"
          aria-label="시작일"
          value={value.custom.from}
          onChange={(e) =>
            onChange({ ...value, custom: { ...value.custom, from: e.target.value } })
          }
        />
        <span>~</span>
        <input
          type="date"
          aria-label="끝일"
          value={value.custom.to}
          onChange={(e) =>
            onChange({ ...value, custom: { ...value.custom, to: e.target.value } })
          }
        />
      </div>
    )}
  </div>
);

export default AttendancePeriod;
