/** 메모 한 줄(일정 패널). 색 막대는 메모지의 색이고, 붙인 파일은 클립으로만 알린다. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TNote } from "types/note";
import { alarmLabel } from "./noteTime";
import style from "./notes.module.scss";

type Props = {
  note: TNote;
  /** 없으면 지금은 고칠 수 없다(다른 메모지를 쓰는 중) */
  onEdit?: () => void;
  onComplete: () => void;
};

const NoteRow = ({ note, onEdit, onComplete }: Props) => {
  const name = note.text.split("\n")[0] || note.files[0]?.name || "";
  const when = note.at ? alarmLabel(note.at) : null;
  return (
    <li className={`${style.row} ${note.at ? style.alarmed : ""}`}>
      <button type="button" className={style.rowOpen} onClick={onEdit} disabled={!onEdit} title={i18n.t("common:note.edit")}>
        <span className={style.rowText}>{name}</span>
        {note.files.length > 0 && <Svg type="paperclip" width="13px" height="13px" />}
        {when && <span className={`${style.when} ${when.late ? style.late : ""}`}>{when.text}</span>}
      </button>
      <button type="button" className={style.check} onClick={onComplete} title={i18n.t("common:note.done")} aria-label={i18n.t("common:note.doneAria", { name })}>
        <Svg type="check" width="12px" height="12px" />
      </button>
    </li>
  );
};

export default NoteRow;
