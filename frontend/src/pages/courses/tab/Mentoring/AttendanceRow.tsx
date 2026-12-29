/**
 * 출석부 한 학생 줄(D안): 이름 옆에 작은 출석·지각·조퇴·결석 버튼.
 * 출석이 아니면 이름 아래(PC는 오른쪽 칸)에 사유·메모를 짧게 보이고, 누르면 사유 창을 연다.
 */
import i18n from "i18n";
import {
  TAttendance,
  TAttendanceStatus,
  TAttendanceStudent,
} from "types/attendances";
import {
  ATTENDANCE_STATUS_OPTIONS,
  attendanceReasonLabel,
} from "utils/attendance";
import style from "./attendance.module.scss";

type Props = {
  index: number;
  row: TAttendanceStudent;
  record?: TAttendance;
  canEdit: boolean;
  onPickStatus: (status: TAttendanceStatus) => void;
  onOpenNote: () => void;
};

const AttendanceRow = ({
  index,
  row,
  record,
  canEdit,
  onPickStatus,
  onOpenNote,
}: Props) => {
  // 출석이어도 메모가 있으면 보이고 고칠 수 있게 한다(#2557)
  const noteRecord = record && (record.status !== "present" || record.memo) ? record : undefined;
  const noteText = noteRecord
    ? [attendanceReasonLabel(noteRecord.reason), noteRecord.memo]
        .filter(Boolean)
        .join(" · ")
    : "";

  let note = null;
  if (!record) {
    note = <span className={style.pending}>{i18n.t("courses:att.row.pending")}</span>;
  } else if (noteRecord && canEdit) {
    note = (
      <button type="button" className={style.noteButton} onClick={onOpenNote}>
        {noteText ? (
          <>
            <span className={style.noteText}>{noteText}</span>
            <span className={style.link}>{i18n.t("courses:att.row.fix")}</span>
          </>
        ) : (
          <span className={style.link}>{i18n.t("courses:att.row.addReason")}</span>
        )}
      </button>
    );
  } else if (noteText) {
    note = <span className={style.noteText}>{noteText}</span>;
  }

  return (
    <div className={style.row}>
      <span className={`${style.center} ${style.index}`}>{index + 1}</span>
      <span className={`${style.center} ${style.grade}`}>
        {row.studentGrade}
      </span>
      <span className={style.name}>
        <b>{row.studentName}</b>
      </span>
      <span className={`${style.muted} ${style.loginId}`}>
        {row.studentId}
      </span>
      <div
        className={style.seg}
        role="group"
        aria-label={i18n.t("courses:att.row.aria", { name: row.studentName ?? "" })}
      >
        {ATTENDANCE_STATUS_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            disabled={!canEdit}
            aria-pressed={record?.status === option.value}
            className={`${style[option.value]} ${
              record?.status === option.value ? style.on : ""
            }`}
            onClick={() => onPickStatus(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <div className={style.note}>{note}</div>
    </div>
  );
};

export default AttendanceRow;
