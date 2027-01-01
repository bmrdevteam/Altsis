/**
 * 학생이 보는 「내 출석」: 상태별 합계와 날짜별 기록(최근 날짜부터).
 * 교사 메모는 서버가 보내지 않는다.
 */
import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import useAttendanceAPI from "hooks/useAttendanceAPI";
import Loading from "components/loading/Loading";
import { TAttendance } from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceReasonLabel,
  attendanceStatusLabel,
  formatSessionLabel,
  summarizeAttendance,
} from "utils/attendance";
import { alertErrorText } from "hooks/_message";
import style from "../Mentoring/attendance.module.scss";

type Props = {
  syllabusId: string;
};

const MyAttendance = ({ syllabusId }: Props) => {
  const { RAttendanceBook } = useAttendanceAPI();
  const readRef = useRef(RAttendanceBook);
  readRef.current = RAttendanceBook;

  const [isLoading, setIsLoading] = useState(true);
  const [records, setRecords] = useState<TAttendance[]>([]);
  /** 읽지 못한 까닭. 합계를 모두 0으로 보이면 결석이 없다는 뜻이 된다. */
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setFailure("");
    readRef
      .current(syllabusId)
      .then((book) => {
        if (!cancelled) setRecords(book.records);
      })
      .catch((err) => {
        if (!cancelled) setFailure(alertErrorText(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [syllabusId]);

  if (isLoading) return <Loading height="200px" />;
  if (failure) return <div className={style.notice} role="alert">{failure}</div>;

  const summary = summarizeAttendance(records);
  const newestFirst = [...records].sort((a, b) =>
    a.date < b.date ? 1 : a.date > b.date ? -1 : 0
  );

  return (
    <div className={style.board}>
      <div className={style.stats}>
        {ATTENDANCE_STATUS_OPTIONS.map((option) => (
          <div key={option.value} className={style.stat}>
            <div className={style.label}>{option.label}</div>
            <div className={style.value}>{summary[option.value]}</div>
          </div>
        ))}
      </div>
      {!newestFirst.length ? (
        <div className={style.notice}>{i18n.t("courses:att.mine.none")}</div>
      ) : (
        <div className={style.history}>
          {newestFirst.map((record) => (
            <div key={record.date} className={style.historyRow}>
              <span className={style.date}>
                {formatSessionLabel(record.date)}
              </span>
              <span
                className={`${style.pill} ${style[record.status]} ${style.on}`}
              >
                {attendanceStatusLabel(record.status)}
              </span>
              {record.reason && (
                <span className={style.reason}>
                  {attendanceReasonLabel(record.reason)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyAttendance;
