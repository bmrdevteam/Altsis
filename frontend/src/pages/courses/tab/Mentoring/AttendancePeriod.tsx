/**
 * 출석 모아보기·내려받기의 기간 고르기: 학기 전체 · 이번 달 · 기간 고르기(시작일~끝일).
 */
import i18n from "i18n";
import { TPeriod, monthPeriod } from "utils/attendanceReport";
import style from "./attendanceSummary.module.scss";

export type TPeriodKind = "all" | "month" | "custom";

export type TPeriodState = { kind: TPeriodKind; custom: TPeriod };

// 이름은 그릴 때 사전(courses:att.period.<kind>)에서 찾는다.
const KINDS: TPeriodKind[] = ["all", "month", "custom"];
const kindLabel = (kind: TPeriodKind) => i18n.t(`courses:att.period.${kind}`);

export const periodRange = (state: TPeriodState, today: string): TPeriod =>
  state.kind === "month"
    ? monthPeriod(today)
    : state.kind === "custom"
    ? state.custom
    : { from: "", to: "" };

export const periodLabel = (state: TPeriodState, today: string) => {
  if (state.kind !== "custom") return kindLabel(state.kind);
  const { from, to } = periodRange(state, today);
  return `${from || i18n.t("courses:att.period.first")}~${to || i18n.t("courses:att.period.last")}`;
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
      aria-label={i18n.t("courses:att.dl.period")}
    >
      {KINDS.map((kind) => (
        <button
          key={kind}
          type="button"
          aria-pressed={value.kind === kind}
          onClick={() => onChange({ ...value, kind })}
        >
          {kindLabel(kind)}
        </button>
      ))}
    </div>
    {value.kind === "custom" && (
      <div className={style.range}>
        <input
          type="date"
          aria-label={i18n.t("courses:att.period.from")}
          value={value.custom.from}
          onChange={(e) =>
            onChange({ ...value, custom: { ...value.custom, from: e.target.value } })
          }
        />
        <span>~</span>
        <input
          type="date"
          aria-label={i18n.t("courses:att.period.to")}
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
