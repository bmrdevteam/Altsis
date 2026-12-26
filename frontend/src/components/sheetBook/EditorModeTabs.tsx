import { useTranslation } from "react-i18next";
import { EDITOR_MODES, TEditorMode } from "./editorModes";
import style from "./sheetBook.module.scss";

type Props = {
  mode: TEditorMode;
  onChange: (mode: TEditorMode) => void;
  disabled?: boolean;
};

/** 문서·시트를 오가는 위쪽 탭 */
const EditorModeTabs = ({ mode, onChange, disabled }: Props) => {
  const { t } = useTranslation("editor");
  return (
    <div className={style.modes} role="tablist" aria-label={t("mode.label")}>
      {EDITOR_MODES.map((item) => (
        <button
          key={item}
          type="button"
          role="tab"
          aria-selected={item === mode}
          disabled={disabled}
          onClick={() => item !== mode && onChange(item)}
        >
          {t(`mode.${item}`)}
        </button>
      ))}
    </div>
  );
};

export default EditorModeTabs;
