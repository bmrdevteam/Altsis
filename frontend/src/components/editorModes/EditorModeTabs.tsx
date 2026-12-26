import { useTranslation } from "react-i18next";
import { EDITOR_MODES, TEditorMode } from "./editorModes";
import style from "./editorModes.module.scss";

type Props = {
  mode: TEditorMode;
  onChange: (mode: TEditorMode) => void;
  /** 고를 수 있는 모드. 없으면 모두 */
  modes?: readonly TEditorMode[];
  disabled?: boolean;
};

/** 모드를 오가는 위쪽 탭. 오갈 모드가 없으면 보이지 않는다. */
const EditorModeTabs = ({ mode, onChange, modes = EDITOR_MODES, disabled }: Props) => {
  const { t } = useTranslation("editor");
  if (modes.length < 2) return null;
  return (
    <div className={style.modes} role="tablist" aria-label={t("mode.label")}>
      {modes.map((item) => (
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
