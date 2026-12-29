import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { EDITOR_MODES, TEditorMode } from "./editorModes";
import ModeIcon from "./ModeIcon";
import style from "./editorModes.module.scss";

export type TPickerRow = { key: string; icon: string; label: string; run: () => void; disabled?: boolean };

type Props = {
  modes?: readonly TEditorMode[];
  onPick: (mode: TEditorMode) => void;
  /** 형태 아래에 두는 다른 시작 방법(파일 불러오기 등) */
  rows?: TPickerRow[];
  /** 펼친 메뉴 안에 있는가. 방향키로 옮겨 다닌다. */
  inMenu?: boolean;
};

/** 문서·시트·발표·홈페이지 가운데 고르는 칸 */
const ModePicker = ({ modes = EDITOR_MODES, onPick, rows = [], inMenu }: Props) => {
  const { t } = useTranslation("editor");
  const role = inMenu ? "menuitem" : undefined;
  return (
    <div className={style.picker}>
      {modes.length > 0 && (
        <div className={style.tiles}>
          {modes.map((mode) => (
            <button key={mode} type="button" role={role} className={style.tile} onClick={() => onPick(mode)}>
              <ModeIcon mode={mode} size="large" />
              {t(`mode.${mode}`)}
            </button>
          ))}
        </div>
      )}
      {rows.length > 0 && (
        <div className={style.pickerRows}>
          {rows.map(({ key, icon, label, run, disabled }) => (
            <button key={key} type="button" role={role} className={style.pickerRow} disabled={disabled} onClick={run}>
              <Svg type={icon} width="18px" height="18px" />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ModePicker;
