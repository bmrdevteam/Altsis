import { useTranslation } from "react-i18next";
import { NO_PRINT_CLASS } from "utils/printArea";
import type { TSheetViewMode } from "./sheetViewMode";
import frame from "./sheetFrame.module.scss";

type Props = {
  /** 이 활동에서 쓸 수 있는 보기 (availableViewModes) */
  modes: TSheetViewMode[];
  value: TSheetViewMode;
  onChange: (mode: TSheetViewMode) => void;
};

/** 활동 기록의 보기 전환. 이미 켜진 보기를 다시 누르면 아무 일도 하지 않는다. */
const SheetViewTabs = ({ modes, value, onChange }: Props) => {
  const { t } = useTranslation("forms");
  return (
    <div
      className={`${frame.tabs} ${NO_PRINT_CLASS}`}
      role="group"
      aria-label={t("sheet.view.mode")}
    >
      {modes.map((mode) => (
        <button
          key={mode}
          type="button"
          className={frame.tab}
          aria-pressed={mode === value}
          onClick={() => mode !== value && onChange(mode)}
        >
          {t(`sheet.viewTab.${mode}`)}
        </button>
      ))}
    </div>
  );
};

export default SheetViewTabs;
