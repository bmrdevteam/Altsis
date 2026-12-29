/**
 * 수업 출석부(D안): 수업 날짜를 하나 고르고 학생마다 이름 옆 작은 버튼으로 출석·지각·조퇴·결석을 누른다.
 * 누르는 즉시 저장한다. 같은 상태를 다시 누르면 그 칸을 비운다.
 * 사유·메모는 「사유 적기」 창에서 적는다. 휴대폰에서도 학생마다 한 줄이다(attendance.module.scss).
 */
import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useAttendanceAPI from "hooks/useAttendanceAPI";
import { Trans } from "react-i18next";
import Loading from "components/loading/Loading";
import {
  TAttendance,
  TAttendanceBook,
  TAttendanceReason,
  TAttendanceStatus,
  TAttendanceStudent,
} from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  mergeSessionDates,
  pickDefaultSession,
  summarizeAttendance,
  todayString,
} from "utils/attendance";
import AttendanceRow from "./AttendanceRow";
import AttendanceDateBar from "./AttendanceDateBar";
import AttendanceNoteSheet from "./AttendanceNoteSheet";
import style from "./attendance.module.scss";

type Props = {
  syllabusId: string;
  students: TAttendanceStudent[];
};

type TSaveState = "idle" | "saving" | "saved" | "error";

const keyOf = (student: string, date: string) => `${student}|${date}`;

const AttendanceBoard = ({ syllabusId, students }: Props) => {
  const { RAttendanceBook, UAttendance, CMarkAllPresent } = useAttendanceAPI();
  const apiRef = useRef({ RAttendanceBook, UAttendance, CMarkAllPresent });
  apiRef.current = { RAttendanceBook, UAttendance, CMarkAllPresent };

  const [isLoading, setIsLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [sessions, setSessions] = useState<string[]>([]);
  const [period, setPeriod] = useState<TAttendanceBook["period"]>(null);
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [records, setRecords] = useState<Record<string, TAttendance>>({});
  const [selectedDate, setSelectedDate] = useState("");
  // 날짜를 옮기면 「저장됨」은 그 날짜 일이 아니라 지운다(#2556 재확인). 저장 중이거나 실패는 남긴다.
  useEffect(() => setSaveState((prev) => (prev === "saved" ? "idle" : prev)), [selectedDate]);
  const [saveState, setSaveState] = useState<TSaveState>("idle");
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const pending = useRef(0);
  // 같은 칸을 빠르게 여러 번 누르면 요청을 차례로 보내, 마지막으로 누른 값이 서버에 남게 한다.
  const chains = useRef<Record<string, Promise<unknown>>>({});

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    apiRef.current
      .RAttendanceBook(syllabusId)
      .then((book) => {
        if (cancelled) return;
        const map: Record<string, TAttendance> = {};
        for (const record of book.records) {
          map[keyOf(record.student, record.date)] = record;
        }
        setCanEdit(book.canEdit);
        setSessions(book.sessions);
        setPeriod(book.period ?? null);
        setRecords(map);
        setSelectedDate(
          pickDefaultSession(
            mergeSessionDates(book.sessions, book.records),
            todayString()
          )
        );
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

  const dates = useMemo(
    () =>
      mergeSessionDates([...sessions, ...extraDates], Object.values(records)),
    [sessions, extraDates, records]
  );

  const datesWithRecords = useMemo(
    () => new Set(Object.values(records).map((record) => record.date)),
    [records]
  );

  const dayRecords = useMemo(
    () =>
      students
        .map((row) => records[keyOf(row.student, selectedDate)])
        .filter((record): record is TAttendance => !!record),
    [students, records, selectedDate]
  );
  const summary = summarizeAttendance(dayRecords);
  const unmarked = students.length - dayRecords.length;

  const track = async <T,>(work: () => Promise<T>) => {
    pending.current += 1;
    setSaveState("saving");
    try {
      const result = await work();
      pending.current -= 1;
      if (pending.current === 0) setSaveState("saved");
      return result;
    } catch (err) {
      pending.current -= 1;
      setSaveState("error");
      throw err;
    }
  };

  const save = (
    student: string,
    next: {
      status: TAttendanceStatus | null;
      reason?: TAttendanceReason;
      memo?: string;
    }
  ) => {
    const key = keyOf(student, selectedDate);
    const before = records[key];
    const date = selectedDate;
    setRecords((prev) => {
      const copy = { ...prev };
      if (next.status === null) delete copy[key];
      else
        copy[key] = {
          _id: before?._id ?? "",
          student,
          date,
          status: next.status,
          reason:
            next.status === "present"
              ? ""
              : next.reason ?? before?.reason ?? "",
          memo: next.memo ?? before?.memo ?? "",
        };
      return copy;
    });
    const previous = chains.current[key] ?? Promise.resolve();
    const request = previous
      .catch(() => undefined)
      .then(() =>
        track(() =>
          apiRef.current.UAttendance({
            syllabus: syllabusId,
            student,
            date,
            status: next.status,
            reason:
              next.status === "present"
                ? ""
                : next.reason ?? before?.reason ?? "",
            memo: next.memo ?? before?.memo ?? "",
          })
        )
      );
    chains.current[key] = request;
    request
      .then((saved) => {
        if (chains.current[key] !== request) return;
        if (!saved) return;
        setRecords((prev) => ({ ...prev, [key]: saved }));
      })
      .catch((err) => {
        if (chains.current[key] !== request) return;
        setRecords((prev) => {
          const copy = { ...prev };
          if (before) copy[key] = before;
          else delete copy[key];
          return copy;
        });
        ALERT_ERROR(err);
      });
  };

  const onPickStatus = (student: string, status: TAttendanceStatus) => {
    const current = records[keyOf(student, selectedDate)];
    const clearing = current?.status === status;
    // 같은 상태를 다시 누르면 그 칸을 지운다. 적어 둔 사유·메모가 있으면 함께 지워지니 먼저 묻는다(#2557).
    if (clearing && (current?.reason || current?.memo) && !window.confirm(i18n.t("courses:att.confirmClear"))) return;
    save(student, { status: clearing ? null : status });
  };

  const onMarkAll = () => {
    const date = selectedDate;
    track(() =>
      apiRef.current.CMarkAllPresent({ syllabus: syllabusId, date })
    )
      .then((dayList) => {
        setRecords((prev) => {
          const copy = { ...prev };
          for (const record of dayList) {
            copy[keyOf(record.student, record.date)] = record;
          }
          return copy;
        });
      })
      .catch(ALERT_ERROR);
  };

  const onAddDate = (date: string) => {
    if (!date) return;
    if (!dates.includes(date)) setExtraDates((prev) => [...prev, date]);
    setSelectedDate(date);
  };

  if (isLoading) return <Loading height="200px" />;

  const done = students.length - unmarked;
  const noteRow = noteFor
    ? students.find((row) => row.student === noteFor)
    : undefined;
  const noteRecord = noteFor ? records[keyOf(noteFor, selectedDate)] : undefined;

  return (
    <div className={style.board}>
      <AttendanceDateBar
        dates={dates}
        selectedDate={selectedDate}
        today={todayString()}
        datesWithRecords={datesWithRecords}
        canAddDate={canEdit}
        period={period}
        onSelect={setSelectedDate}
        onAddDate={onAddDate}
      />

      {!selectedDate ? (
        <div className={style.notice}>
          {i18n.t(canEdit ? "courses:att.noDatesEdit" : "courses:att.noDates")}
        </div>
      ) : !students.length ? (
        <div className={style.notice}>{i18n.t("courses:att.noStudents")}</div>
      ) : (
        <>
          <div className={style.toolbar}>
            <div className={style.summary}>
              {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                <span
                  key={option.value}
                  className={`${style.count} ${style[option.value]}`}
                >
                  {option.label}
                  <b>{summary[option.value]}</b>
                </span>
              ))}
            </div>
            <div className={style.progress}>
              <span className={style.track}>
                <span
                  className={style.fill}
                  style={{ width: `${(done * 100) / students.length}%` }}
                />
              </span>
              <span>
                {i18n.t("courses:att.progress", { done, total: students.length })}
              </span>
              {saveState !== "idle" && (
                <span
                  className={`${style.saveState} ${
                    saveState === "error" ? style.error : ""
                  }`}
                >
                  {saveState === "saving"
                    ? i18n.t("courses:att.saving")
                    : saveState === "saved"
                    ? i18n.t("courses:att.saved")
                    : i18n.t("courses:att.saveFailed")}
                </span>
              )}
            </div>
          </div>

          <div className={style.table} style={{ "--attendance-options": ATTENDANCE_STATUS_OPTIONS.length } as React.CSSProperties}>
            <div className={`${style.row} ${style.head}`}>
              <span className={style.center}>No</span>
              <span className={style.center}>{i18n.t("courses:c.grade")}</span>
              <span>{i18n.t("courses:c.name")}</span>
              <span>ID</span>
              <span>{i18n.t("courses:att.statusCol")}</span>
              <span>{i18n.t("courses:att.noteCol")}</span>
            </div>
            {students.map((row, index) => (
              <AttendanceRow
                key={`${row.student}|${selectedDate}`}
                index={index}
                row={row}
                record={records[keyOf(row.student, selectedDate)]}
                canEdit={canEdit}
                onPickStatus={(status) => onPickStatus(row.student, status)}
                onOpenNote={() => setNoteFor(row.student)}
              />
            ))}
          </div>

          {canEdit && unmarked > 0 && (
            <div className={style.footer}>
              <span>
                <Trans i18n={i18n} ns="courses" i18nKey="att.left" values={{ n: unmarked }} components={{ b: <b /> }} />
              </span>
              <button
                type="button"
                className={style.markAll}
                onClick={onMarkAll}
              >
                {i18n.t("courses:att.markRest", { n: unmarked })}
              </button>
            </div>
          )}
        </>
      )}

      {noteFor && noteRow && noteRecord && (
        <AttendanceNoteSheet
          name={noteRow.studentName ?? ""}
          date={selectedDate}
          record={noteRecord}
          onClose={() => setNoteFor(null)}
          onSave={(next) => save(noteFor, next)}
        />
      )}
    </div>
  );
};

export default AttendanceBoard;
