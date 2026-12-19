/**
 * 출석부 한 학생 줄: 출결 버튼 넷과, 출석이 아닐 때 사유·메모.
 * 메모는 칸을 벗어나거나 Enter를 누를 때 저장한다.
 */
import { useState } from "react";
import {
  TAttendance,
  TAttendanceReason,
  TAttendanceStatus,
  TAttendanceStudent,
} from "types/attendances";
import {
  ATTENDANCE_REASON_OPTIONS,
  ATTENDANCE_STATUS_OPTIONS,
} from "utils/attendance";
import style from "./attendance.module.scss";

type Props = {
  index: number;
  row: TAttendanceStudent;
  record?: TAttendance;
  canEdit: boolean;
  onPickStatus: (status: TAttendanceStatus) => void;
  onChangeReason: (reason: TAttendanceReason) => void;
  onChangeMemo: (memo: string) => void;
};

const AttendanceRow = ({
  index,
  row,
  record,
  canEdit,
  onPickStatus,
  onChangeReason,
  onChangeMemo,
}: Props) => {
  const [memoDraft, setMemoDraft] = useState<string | undefined>(undefined);
  // 출석이 아닌 칸에만 사유·메모를 둔다.
  const noteRecord = record && record.status !== "present" ? record : undefined;

  return (
    <div className={style.row}>
      <span className={`${style.center} ${style.index}`}>{index + 1}</span>
      <span className={`${style.center} ${style.grade}`}>
        {row.studentGrade}
      </span>
      <span>
        <b>{row.studentName}</b>
      </span>
      <span className={`${style.muted} ${style.loginId}`}>
        {row.studentId}
      </span>
      <div className={style.pills}>
        {ATTENDANCE_STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={!canEdit}
            aria-pressed={record?.status === option.value}
            className={`${style.pill} ${style[option.value]} ${
              record?.status === option.value ? style.on : ""
            }`}
            onClick={() => onPickStatus(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className={style.note}>
        {noteRecord && (
          <>
            <select
              aria-label="사유"
              disabled={!canEdit}
              value={noteRecord.reason}
              onChange={(e) =>
                onChangeReason(e.target.value as TAttendanceReason)
              }
            >
              <option value="">사유 없음</option>
              {ATTENDANCE_REASON_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <input
              aria-label="메모"
              placeholder="메모"
              maxLength={200}
              disabled={!canEdit}
              value={memoDraft ?? noteRecord.memo}
              onChange={(e) => setMemoDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={() => {
                if (memoDraft === undefined) return;
                setMemoDraft(undefined);
                if (memoDraft !== noteRecord.memo) onChangeMemo(memoDraft);
              }}
            />
          </>
        )}
      </div>
    </div>
  );
};

export default AttendanceRow;
