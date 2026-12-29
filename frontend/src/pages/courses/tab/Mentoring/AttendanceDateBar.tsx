/**
 * 출석부 날짜 고르기(D안): ‹ 이전 수업 · [달력 아이콘 날짜] · 다음 수업 ›.
 * 가운데를 누르면 수업 날짜 목록이 열리고, 교사는 그 아래에서 다른 날을 고를 수 있다.
 */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { formatSessionLabel } from "utils/attendance";
import style from "./attendance.module.scss";

type Props = {
  dates: string[];
  selectedDate: string;
  today: string;
  datesWithRecords: Set<string>;
  canAddDate: boolean;
  /** 학기 기간: 「다른 날」은 이 안에서만 고른다(#2556) */
  period?: { start: string; end: string } | null;
  onSelect: (date: string) => void;
  onAddDate: (date: string) => void;
};

const Chevron = ({ left }: { left?: boolean }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
    <path d={left ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
  </svg>
);

const AttendanceDateBar = ({
  dates,
  selectedDate,
  today,
  datesWithRecords,
  canAddDate,
  period,
  onSelect,
  onAddDate,
}: Props) => {
  const [open, setOpen] = useState(false);
  const commitDate = (input: HTMLInputElement) => {
    const date = input.value;
    input.value = "";
    if (!date || (period && (date < period.start || date > period.end))) return;
    onAddDate(date);
    setOpen(false);
  };
  const listRef = useRef<HTMLDivElement>(null);
  const index = dates.indexOf(selectedDate);

  useEffect(() => {
    if (!open) return;
    const active = listRef.current?.querySelector("[aria-current='true']");
    if (active instanceof HTMLElement) active.scrollIntoView({ block: "center" });
  }, [open]);

  const pick = (date: string) => {
    onSelect(date);
    setOpen(false);
  };

  return (
    <div className={style.dateBar}>
      <button
        type="button"
        className={style.dateStep}
        aria-label={i18n.t("courses:att.prev")}
        disabled={index <= 0}
        onClick={() => onSelect(dates[index - 1])}
      >
        <Chevron left />
      </button>
      <button
        type="button"
        className={style.dateMain}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M3 9h18M8 2v4M16 2v4" />
        </svg>
        {selectedDate ? formatSessionLabel(selectedDate) : i18n.t("courses:att.pickDate")}
        {selectedDate === today && <span className={style.todayBadge}>{i18n.t("courses:att.today")}</span>}
      </button>
      <button
        type="button"
        className={style.dateStep}
        aria-label={i18n.t("courses:att.next")}
        disabled={index < 0 || index >= dates.length - 1}
        onClick={() => onSelect(dates[index + 1])}
      >
        <Chevron />
      </button>

      {open && (
        <>
          <button
            type="button"
            className={style.dateDim}
            aria-label={i18n.t("courses:c.close")}
            onClick={() => setOpen(false)}
          />
          <div className={style.datePanel} ref={listRef}>
            {dates.map((date) => (
              <button
                key={date}
                type="button"
                aria-current={date === selectedDate}
                className={date === selectedDate ? style.active : ""}
                onClick={() => pick(date)}
              >
                {formatSessionLabel(date)}
                {date === today && <span className={style.todayBadge}>{i18n.t("courses:att.today")}</span>}
                {datesWithRecords.has(date) && <span className={style.dot} />}
              </button>
            ))}
            {canAddDate && (
              <label className={style.addDate}>
                {i18n.t("courses:att.otherDay")}
                {/* 키보드로 연도를 쓰는 중에 고르지 않게, Enter나 칸을 벗어날 때 고른다(#2556) */}
                <input
                  type="date"
                  min={period?.start}
                  max={period?.end}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitDate(e.currentTarget);
                  }}
                  onBlur={(e) => commitDate(e.currentTarget)}
                />
              </label>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AttendanceDateBar;
