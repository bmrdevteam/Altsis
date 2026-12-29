/** 메모지 한 장. 알림이 있으면 파란색이고 시각을 적는다. 누르면 고치고, 네모를 누르면 끝낸다. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import { TDriveItem } from "types/drive";
import { TNote } from "types/note";
import NoteFiles from "./NoteFiles";
import { alarmLabel } from "./noteTime";
import style from "./notes.module.scss";

const TITLE_MAX = 40;

type Props = {
  note: TNote;
  pictureOf: (item: TDriveItem) => string | undefined;
  onOpenFile: (item: TDriveItem) => void;
  /** 없으면 지금은 고칠 수 없다(다른 메모지를 쓰는 중) */
  onEdit?: () => void;
  onComplete: () => void;
  onReopen: () => void;
  onRemove: () => void;
};

const NoteCard = ({ note, pictureOf, onOpenFile, onEdit, onComplete, onReopen, onRemove }: Props) => {
  const name = note.text.split("\n")[0] || note.files[0]?.name || "";
  const when = note.at ? alarmLabel(note.at) : null;
  // 짧은 첫 줄은 제목으로 본다. 길게 이어 쓴 글은 통째로 굵어지지 않게 둔다.
  const whole = note.text || name;
  const [first, ...rest] = whole.split("\n");
  const text = first.length > TITLE_MAX ? whole : [<b key="title">{first}</b>, ...(rest.length ? [`\n${rest.join("\n")}`] : [])];
  const shownFiles = note.files.map((item) => ({ key: item.id, name: item.name, picture: pictureOf(item), onOpen: () => onOpenFile(item) }));
  return (
    <li className={`${style.note} ${note.at ? style.alarmed : ""}`}>
      {note.completed ? (
        <div className={style.text}>{text}</div>
      ) : (
        <button type="button" className={style.open} onClick={onEdit} disabled={!onEdit} title={i18n.t("common:note.edit")}>
          <span className={style.text}>{text}</span>
        </button>
      )}
      <NoteFiles files={shownFiles.filter(({ picture }) => picture)} />
      <NoteFiles files={shownFiles.filter(({ picture }) => !picture)} />
      <div className={style.foot}>
        {when && <span className={`${style.when} ${when.late && !note.completed ? style.late : ""}`}>{when.text}</span>}
        {note.completed ? (
          <>
            <button type="button" className={style.small} onClick={onReopen}>
              {i18n.t("common:note.reopen")}
            </button>
            <button type="button" className={style.icon} onClick={onRemove} aria-label={i18n.t("common:note.removeAria", { name })}>
              <Svg type="trash" width="16px" height="16px" />
            </button>
          </>
        ) : (
          <button type="button" className={style.check} onClick={onComplete} title={i18n.t("common:note.done")} aria-label={i18n.t("common:note.doneAria", { name })}>
            <Svg type="check" width="12px" height="12px" />
          </button>
        )}
      </div>
    </li>
  );
};

export default NoteCard;
