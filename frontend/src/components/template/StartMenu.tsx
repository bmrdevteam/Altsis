/** 관리 화면의 「추가」 단추와 메뉴: 새로 만들기 · 템플릿 · (있으면) 파일로 만들기. 보드의 활동 만들기 메뉴와 같은 차례다. */
import { useTranslation } from "react-i18next";
import DriveMenu, { TMenuEntry } from "components/drive/DriveMenu";
import style from "components/panel/panel.module.scss";

type TRuns = { onNew: () => void; onTemplate?: () => void; onFile?: () => void };

/** 시작 메뉴의 줄. 줄 수 없는 일은 빠진다 */
export const useStartEntries = ({ onNew, onTemplate, onFile }: TRuns): TMenuEntry[] => {
  const { t } = useTranslation("boards");
  return [
    { key: "new", icon: "plus", label: t("activity.createNew"), run: onNew },
    ...(onTemplate ? [{ key: "template", icon: "article", label: t("activity.createFromTemplate"), run: onTemplate }] : []),
    ...(onFile ? [{ key: "file", icon: "upload", label: t("activity.createFromFile"), run: onFile }] : []),
  ];
};

const StartMenu = ({ label, ...runs }: TRuns & { label: string }) => (
  <DriveMenu entries={useStartEntries(runs)} className={`${style.button} ${style.primary}`}>
    {label}
  </DriveMenu>
);

export default StartMenu;
