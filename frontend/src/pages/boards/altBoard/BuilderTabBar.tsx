import { useTranslation } from "react-i18next";
import moveTabFocus from "components/tab/moveTabFocus";
import style from "./altBoard.module.scss";

export type TBuilderTab = "form" | "output" | "settings";
const TABS = [
  ["form", "builder.tab.form"],
  ["output", "output.tab"],
  ["settings", "builder.tab.settings"],
] as const;

/** 활동 만들기의 양식·출력 양식(설정에서 켰을 때만)·설정. 보드 탭과 같은 밑줄 모양이다. */
const BuilderTabBar = ({ value, withOutput, onChange }: { value: TBuilderTab; withOutput: boolean; onChange: (next: TBuilderTab) => void }) => {
  const { t } = useTranslation("forms");
  return (
    <div className={style.builderTabBar} role="tablist">
      {TABS.filter(([key]) => key !== "output" || withOutput).map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
          tabIndex={value === key ? 0 : -1}
          className={`${style.builderTabItem} ${value === key ? style.builderTabItemActive : ""}`}
          onClick={() => onChange(key)}
          onKeyDown={moveTabFocus}
        >
          {t(label)}
        </button>
      ))}
    </div>
  );
};

export default BuilderTabBar;
