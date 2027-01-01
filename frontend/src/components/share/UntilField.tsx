/** 링크가 열리는 마지막 날 고르기. 외부 공유와 계정 없이 받는 활동이 함께 쓴다 */
import { useState } from "react";
import i18n from "i18n";
import { formatDayWith } from "i18n/format";
import { addDays, todayKey } from "i18n/schoolTime";
import style from "./share.module.scss";

/** 고르기 목록의 날(오늘부터) */
const DAYS_AHEAD = [7, 30, 90];
const NO_LIMIT = "none";
const PICK = "pick";

const dayText = (key: string): string => {
  const [year, month, day] = key.split("-").map(Number);
  const sameYear = key.slice(0, 4) === todayKey().slice(0, 4);
  return i18n.t("boards:shareOut.until", { day: formatDayWith({ year, month, day }, { ...(sameYear ? {} : { year: "numeric" }), month: "long", day: "numeric" }) });
};

type Props = { until: string | null; onChange: (until: string | null) => void; /** 「기한 없음」을 고를 수 없다 */ always?: boolean };

const UntilField = ({ until, onChange, always }: Props) => {
  const [picking, setPicking] = useState(false);
  const label = i18n.t("boards:shareOut.limit");
  const ahead = DAYS_AHEAD.map((days) => addDays(todayKey(), days)).filter((day): day is string => Boolean(day));
  const days = (until && !ahead.includes(until) ? [until, ...ahead] : ahead).sort();

  if (picking) {
    return (
      <input
        type="date"
        className={style.field}
        aria-label={label}
        autoFocus
        min={todayKey()}
        defaultValue={until ?? ""}
        onBlur={({ target }) => {
          setPicking(false);
          if (target.value && target.value !== until && target.value >= todayKey()) onChange(target.value);
        }}
      />
    );
  }
  return (
    <select
      className={style.field}
      aria-label={label}
      value={until ?? NO_LIMIT}
      onChange={({ target }) => {
        if (target.value === PICK) setPicking(true);
        else onChange(target.value === NO_LIMIT ? null : target.value);
      }}
    >
      {days.map((day) => (
        <option key={day} value={day}>
          {dayText(day)}
        </option>
      ))}
      <option value={PICK}>{i18n.t("boards:shareOut.pickDay")}</option>
      {!always && <option value={NO_LIMIT}>{i18n.t("boards:shareOut.noLimit")}</option>}
    </select>
  );
};

export default UntilField;
