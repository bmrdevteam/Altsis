/** 메모지에 붙인 것들: 그림은 작은 그림으로, 나머지는 이름으로. onRemove가 있으면 떼는 단추를 단다(쓰는 창). */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import style from "./notes.module.scss";

export type TShownFile = { key: string; name: string; picture?: string; onOpen?: () => void; onRemove?: () => void };

const NoteFiles = ({ files }: { files: TShownFile[] }) => {
  if (!files.length) return null;
  return (
    <ul className={style.files}>
      {files.map(({ key, name, picture, onOpen, onRemove }) => {
        const body = picture ? (
          <img src={picture} alt={name} />
        ) : (
          <>
            <Svg type="paperclip" width="12px" height="12px" />
            <span className={style.fileName}>{name}</span>
          </>
        );
        return (
          <li key={key} className={picture ? style.picture : style.file}>
            {onOpen ? (
              <button type="button" className={style.fileOpen} onClick={onOpen} title={name}>
                {body}
              </button>
            ) : (
              <span className={style.fileOpen}>{body}</span>
            )}
            {onRemove && (
              <button type="button" className={style.fileRemove} onClick={onRemove} aria-label={i18n.t("common:note.detachAria", { name })}>
                <Svg type="x" width="12px" height="12px" />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
};

export default NoteFiles;
