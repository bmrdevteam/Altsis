/**
 * 출석 모아보기(교사): 기간 안 학생별 출석·지각·조퇴·결석 횟수와 출석률.
 * [학생별 합계 | 날짜별 표] 두 모양으로 보고, 내려받기 창에서 엑셀·CSV로 받는다.
 * 출석률은 적은 수업 중 결석이 아닌 비율이다.
 */
import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useAttendanceAPI from "hooks/useAttendanceAPI";
import Loading from "components/loading/Loading";
import { TAttendance, TAttendanceStatus, TAttendanceStudent } from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceReasonLabel,
  formatSessionLabel,
  mergeSessionDates,
  todayString,
} from "utils/attendance";
import {
  TStudentSummary,
  datesInPeriod,
  sortByRate,
  summarizeClass,
  summarizeStudents,
} from "utils/attendanceReport";
import AttendancePeriod, { TPeriodState, periodLabel, periodRange } from "./AttendancePeriod";
import AttendanceDownload from "./AttendanceDownload";
import style from "./attendanceSummary.module.scss";

type Props = {
  syllabusId: string;
  classTitle: string;
  students: TAttendanceStudent[];
};

const SYMBOL: Record<TAttendanceStatus, string> = {
  present: "○",
  late: "△",
  early: "▽",
  absent: "✕",
};

const StackBar = ({ row }: { row: TStudentSummary }) => (
  <span className={style.stack} aria-hidden="true">
    {row.recorded > 0 &&
      ATTENDANCE_STATUS_OPTIONS.map((option) =>
        row.counts[option.value] ? (
          <span
            key={option.value}
            className={style[option.value]}
            style={{ width: `${(row.counts[option.value] * 100) / row.recorded}%` }}
          />
        ) : null
      )}
  </span>
);

const AttendanceSummary = ({ syllabusId, classTitle, students }: Props) => {
  const { RAttendanceBook } = useAttendanceAPI();
  const readRef = useRef(RAttendanceBook);
  readRef.current = RAttendanceBook;

  const [isLoading, setIsLoading] = useState(true);
  const [sessions, setSessions] = useState<string[]>([]);
  const [records, setRecords] = useState<TAttendance[]>([]);
  const [period, setPeriod] = useState<TPeriodState>({ kind: "all", custom: { from: "", to: "" } });
  const [shape, setShape] = useState<"students" | "dates">("students");
  const [openStudent, setOpenStudent] = useState<string | null>(null);
  const [isDownloadOpen, setIsDownloadOpen] = useState(false);
  const today = todayString();

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    readRef
      .current(syllabusId)
      .then((book) => {
        if (cancelled) return;
        setSessions(book.sessions);
        setRecords(book.records);
      })
      .catch((err) => {
        if (!cancelled) ALERT_ERROR(err);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [syllabusId]);

  // 아직 오지 않은 수업은 기록이 있을 때만 넣는다.
  const dates = useMemo(() => {
    const recorded = new Set(records.map((record) => record.date));
    const all = mergeSessionDates(sessions, records).filter(
      (date) => date <= today || recorded.has(date)
    );
    return datesInPeriod(all, periodRange(period, today));
  }, [sessions, records, period, today]);

  const rows = useMemo(
    () => summarizeStudents(students, records, dates, today),
    [students, records, dates, today]
  );
  const sorted = useMemo(() => sortByRate(rows), [rows]);
  const total = summarizeClass(rows, dates);
  const periodText = periodLabel(period, today);

  if (isLoading) return <Loading height="200px" />;

  const times = (n: number) => i18n.t("courses:att.sum.times", { n });
  const people = (n: number) => i18n.t(n === 1 ? "courses:att.sum.peopleOne" : "courses:att.sum.peopleMany", { n });
  const tile = (label: string, value: string, sub: string, tone?: TAttendanceStatus) => (
    <div className={style.tile}>
      <div className={style.tileLabel}>{label}</div>
      <div className={`${style.tileValue} ${tone ? style[tone] : ""}`}>{value}</div>
      <div className={style.tileSub}>{sub}</div>
    </div>
  );

  return (
    <div className={style.summary}>
      <div className={style.top}>
        <AttendancePeriod value={period} onChange={setPeriod} />
        <button type="button" className={style.download} onClick={() => setIsDownloadOpen(true)}>
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
          </svg>
          {i18n.t("courses:att.sum.download")}
        </button>
      </div>

      <div className={style.tiles}>
        {tile(i18n.t("courses:att.sum.sessions"), times(total.sessions), periodText)}
        {tile(i18n.t("courses:att.sum.avgRate"), total.rate === null ? "-" : `${total.rate}%`, i18n.t("courses:att.sum.avgRateSub"), "present")}
        {tile(i18n.t("courses:att.sum.late"), times(total.counts.late), people(total.students.late), "late")}
        {tile(i18n.t("courses:att.sum.early"), times(total.counts.early), people(total.students.early), "early")}
        {tile(i18n.t("courses:att.sum.absent"), times(total.counts.absent), people(total.students.absent), "absent")}
      </div>

      <div className={style.shapeRow}>
        <div className={style.seg} role="group" aria-label={i18n.t("courses:att.sum.shapeAria")}>
          <button type="button" aria-pressed={shape === "students"} onClick={() => setShape("students")}>
            {i18n.t("courses:att.sum.byStudent")}
          </button>
          <button type="button" aria-pressed={shape === "dates"} onClick={() => setShape("dates")}>
            {i18n.t("courses:att.sum.byDate")}
          </button>
        </div>
        <span className={style.hint}>
          {shape === "students" ? i18n.t("courses:att.sum.hintStudents") : i18n.t("courses:att.sum.legend")}
        </span>
      </div>

      {!students.length ? (
        <div className={style.notice}>{i18n.t("courses:att.noStudents")}</div>
      ) : !dates.length ? (
        <div className={style.notice}>{i18n.t("courses:att.sum.noSessions")}</div>
      ) : shape === "students" ? (
        <div className={style.list}>
          {sorted.map((row) => {
            const isOpen = openStudent === row.student.student;
            const parts = (["late", "early", "absent"] as TAttendanceStatus[])
              .filter((status) => row.counts[status])
              .map((status) => `${ATTENDANCE_STATUS_OPTIONS.find((o) => o.value === status)?.label} ${row.counts[status]}`);
            return (
              <div key={row.student.student} className={style.item}>
                <button
                  type="button"
                  className={style.itemHead}
                  aria-expanded={isOpen}
                  onClick={() => setOpenStudent(isOpen ? null : row.student.student)}
                >
                  <span className={style.who}>
                    <b>{row.student.studentName}</b>
                    <small>
                      {!row.recorded ? i18n.t("courses:att.sum.noRecord") : parts.length ? parts.join(" · ") : i18n.t("courses:att.sum.allPresent")}
                      {row.missing > 0 && ` · ${i18n.t("courses:att.sum.missing", { n: row.missing })}`}
                    </small>
                  </span>
                  <StackBar row={row} />
                  <b className={`${style.rate} ${row.rate !== null && row.rate < 85 ? style.low : ""}`}>
                    {row.rate === null ? "-" : `${row.rate}%`}
                  </b>
                </button>
                {isOpen && (
                  <div className={style.detail}>
                    {!row.records.length && <div className={style.hint}>{i18n.t("courses:att.sum.noRecords")}</div>}
                    {[...row.records].reverse().map((record) => (
                      <div key={record.date} className={style.detailRow}>
                        <span className={style.detailDate}>{formatSessionLabel(record.date)}</span>
                        <span className={`${style.badge} ${style[record.status]}`}>
                          {ATTENDANCE_STATUS_OPTIONS.find((o) => o.value === record.status)?.label}
                        </span>
                        <span className={style.detailNote}>
                          {[attendanceReasonLabel(record.reason), record.memo].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className={style.gridWrap}>
          <table className={style.grid}>
            <thead>
              <tr>
                <th scope="col" className={style.sticky}>{i18n.t("courses:c.name")}</th>
                {dates.map((date) => (
                  <th key={date} scope="col">{formatSessionLabel(date)}</th>
                ))}
                <th scope="col">{i18n.t("courses:att.sum.rate")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const byDate: Record<string, TAttendance> = {};
                for (const record of row.records) byDate[record.date] = record;
                return (
                  <tr key={row.student.student}>
                    <th scope="row" className={style.sticky}>{row.student.studentName}</th>
                    {dates.map((date) => {
                      const record = byDate[date];
                      return (
                        <td key={date} className={record ? style[record.status] : style.empty} title={record ? [attendanceReasonLabel(record.reason), record.memo].filter(Boolean).join(" · ") : undefined}>
                          {record ? SYMBOL[record.status] : "·"}
                        </td>
                      );
                    })}
                    <td>
                      <b>{row.rate === null ? "-" : `${row.rate}%`}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {isDownloadOpen && (
        <AttendanceDownload
          classTitle={classTitle}
          rows={rows}
          dates={dates}
          period={period}
          periodText={periodText}
          onChangePeriod={setPeriod}
          onClose={() => setIsDownloadOpen(false)}
        />
      )}
    </div>
  );
};

export default AttendanceSummary;
