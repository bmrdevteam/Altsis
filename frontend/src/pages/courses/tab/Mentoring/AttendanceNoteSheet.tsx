/**
 * 사유 적기 창(D안). 휴대폰에서는 아래에서 올라오고, PC에서는 가운데 뜬다.
 * 출결·사유·메모를 한꺼번에 고쳐 「저장」을 누를 때 저장한다. 메모는 교사만 본다.
 */
import i18n from "i18n";
import { useEffect, useState } from "react";
import {
  TAttendance,
  TAttendanceReason,
  TAttendanceStatus,
} from "types/attendances";
import {
  ATTENDANCE_REASON_OPTIONS,
  ATTENDANCE_STATUS_OPTIONS,
  formatSessionLabel,
} from "utils/attendance";
import style from "./attendance.module.scss";

type Props = {
  name: string;
  date: string;
  record: TAttendance;
  onClose: () => void;
  onSave: (next: {
    status: TAttendanceStatus;
    reason: TAttendanceReason;
    memo: string;
  }) => void;
};

const AttendanceNoteSheet = ({ name, date, record, onClose, onSave }: Props) => {
  const [status, setStatus] = useState<TAttendanceStatus>(record.status);
  const [reason, setReason] = useState<TAttendanceReason>(record.reason);
  const [memo, setMemo] = useState(record.memo);

  // 고친 것이 있으면 Esc·바깥 누르기로 닫기 전에 묻는다(#2557). × 단추도 같다.
  const dirty = status !== record.status || reason !== record.reason || memo.trim() !== (record.memo || "").trim();
  const closeAsking = () => {
    if (dirty && !window.confirm(i18n.t("courses:att.note.confirmClose"))) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAsking();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onSubmit = () => {
    onSave({
      status,
      reason: status === "present" ? "" : reason,
      memo: memo.trim(),
    });
    onClose();
  };

  return (
    <div className={style.sheetLayer}>
      <button
        type="button"
        className={style.sheetDim}
        aria-label={i18n.t("courses:c.close")}
        onClick={closeAsking}
      />
      <div
        className={style.sheet}
        role="dialog"
        aria-modal="true"
        aria-label={i18n.t("courses:att.note.aria", { name })}
      >
        <div className={style.sheetHead}>
          <b>
            {name} · {formatSessionLabel(date)}
          </b>
          <button
            type="button"
            className={style.sheetClose}
            aria-label={i18n.t("courses:c.close")}
            onClick={closeAsking}
          >
            ×
          </button>
        </div>

        <div className={style.sheetLabel}>{i18n.t("courses:att.statusCol")}</div>
        <div className={style.choiceRow}>
          {ATTENDANCE_STATUS_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={status === option.value}
              className={`${style.choice} ${style[option.value]} ${
                status === option.value ? style.on : ""
              }`}
              onClick={() => setStatus(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {status !== "present" && (
          <>
            <div className={style.sheetLabel}>{i18n.t("courses:att.note.reason")}</div>
            <div className={style.choiceRow}>
              {ATTENDANCE_REASON_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={reason === option.value}
                  className={`${style.choice} ${style.reason} ${
                    reason === option.value ? style.on : ""
                  }`}
                  onClick={() =>
                    setReason(reason === option.value ? "" : option.value)
                  }
                >
                  {option.label}
                </button>
              ))}
            </div>
          </>
        )}

        <label className={style.sheetLabel} htmlFor="attendance-memo">
          {i18n.t("courses:att.note.memo")} <span className={style.muted}>{i18n.t("courses:att.note.teacherOnly")}</span>
        </label>
        <textarea
          id="attendance-memo"
          className={style.memo}
          maxLength={200}
          value={memo}
          onChange={(e) => setMemo(e.target.value)}
        />

        <button type="button" className={style.sheetSave} onClick={onSubmit}>
          {i18n.t("courses:c.save")}
        </button>
      </div>
    </div>
  );
};

export default AttendanceNoteSheet;
