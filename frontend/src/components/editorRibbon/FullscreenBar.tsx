import i18n from "i18n";
import style from "components/markdown/editorTools.module.scss";

type Props = {
  title?: string;
  onExit: () => void;
  /** 전체 화면이 화면의 저장 단추를 가리므로 여기에도 둔다 */
  onSave?: () => void;
};

/** 전체 화면으로 편 편집기의 맨 윗줄 */
const FullscreenBar = ({ title, onExit, onSave }: Props) => (
  <div className={style.fullscreenBar}>
    <strong className={style.docTitle}>{title}</strong>
    <button type="button" className={style.docBtn} onClick={onExit}>
      {i18n.t("editor:doc.exit")}
    </button>
    {onSave && (
      <button type="button" className={`${style.docBtn} ${style.docBtnPrimary}`} onClick={onSave}>
        {i18n.t("editor:c.save")}
      </button>
    )}
  </div>
);

export default FullscreenBar;
