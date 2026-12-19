/**
 * 수업 출석부(A안): 수업 날짜를 하나 고르고 학생마다 출석·지각·조퇴·결석을 누른다.
 * 누르는 즉시 저장한다. 같은 상태를 다시 누르면 그 칸을 비운다.
 * 휴대폰에서는 학생마다 카드로 보인다(attendance.module.scss).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useAttendanceAPI from "hooks/useAttendanceAPI";
import Loading from "components/loading/Loading";
import {
  TAttendance,
  TAttendanceReason,
  TAttendanceStatus,
  TAttendanceStudent,
} from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  formatSessionLabel,
  mergeSessionDates,
  pickDefaultSession,
  summarizeAttendance,
  todayString,
} from "utils/attendance";
import AttendanceRow from "./AttendanceRow";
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
  const [extraDates, setExtraDates] = useState<string[]>([]);
  const [records, setRecords] = useState<Record<string, TAttendance>>({});
  const [selectedDate, setSelectedDate] = useState("");
  const [saveState, setSaveState] = useState<TSaveState>("idle");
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
    save(student, { status: current?.status === status ? null : status });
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

  return (
    <div className={style.board}>
      <div className={style.sessions}>
        {dates.map((date) => (
          <button
            key={date}
            type="button"
            className={`${style.session} ${
              date === selectedDate ? style.active : ""
            }`}
            onClick={() => setSelectedDate(date)}
          >
            {formatSessionLabel(date)}
            {datesWithRecords.has(date) && <span className={style.dot} />}
          </button>
        ))}
        {canEdit && (
          <label className={style.addDate}>
            다른 날
            <input
              type="date"
              value=""
              onChange={(e) => onAddDate(e.target.value)}
            />
          </label>
        )}
      </div>

      {!selectedDate ? (
        <div className={style.notice}>
          시간표나 학기 기간이 없어 수업 날짜를 만들지 못했어요.
          {canEdit && " 위 「다른 날」에서 날짜를 골라 출석을 적을 수 있어요."}
        </div>
      ) : !students.length ? (
        <div className={style.notice}>아직 수강생이 없어요.</div>
      ) : (
        <>
          <div className={style.toolbar}>
            <div className={style.summary}>
              {ATTENDANCE_STATUS_OPTIONS.map((option) => (
                <span key={option.value} className={style.count}>
                  {option.label}
                  <b>{summary[option.value]}</b>
                </span>
              ))}
              <span className={style.count}>
                미입력<b>{unmarked}</b>
              </span>
            </div>
            {saveState !== "idle" && (
              <span
                className={`${style.saveState} ${
                  saveState === "error" ? style.error : ""
                }`}
              >
                {saveState === "saving"
                  ? "저장 중…"
                  : saveState === "saved"
                  ? "자동 저장됨"
                  : "저장하지 못했어요"}
              </span>
            )}
            {canEdit && (
              <button
                type="button"
                className={style.markAll}
                disabled={unmarked === 0}
                onClick={onMarkAll}
              >
                모두 출석
              </button>
            )}
          </div>

          <div className={style.table}>
            <div className={`${style.row} ${style.head}`}>
              <span className={style.center}>No</span>
              <span className={style.center}>학년</span>
              <span>이름</span>
              <span>ID</span>
              <span>출결</span>
              <span>사유·메모 (메모는 교사만 보여요)</span>
            </div>
            {students.map((row, index) => (
              <AttendanceRow
                key={`${row.student}|${selectedDate}`}
                index={index}
                row={row}
                record={records[keyOf(row.student, selectedDate)]}
                canEdit={canEdit}
                onPickStatus={(status) => onPickStatus(row.student, status)}
                onChangeReason={(reason) => {
                  const record = records[keyOf(row.student, selectedDate)];
                  if (record) save(row.student, { status: record.status, reason });
                }}
                onChangeMemo={(memo) => {
                  const record = records[keyOf(row.student, selectedDate)];
                  if (record) save(row.student, { status: record.status, memo });
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};

export default AttendanceBoard;
