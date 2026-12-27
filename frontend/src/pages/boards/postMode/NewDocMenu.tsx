import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TEditorMode } from "components/editorModes/editorModes";
import ModeMenu from "components/editorModes/ModeMenu";
import type { TPickerRow } from "components/editorModes/ModePicker";

type Props = {
  className: string;
  children: ReactNode;
  onNew: (mode: TEditorMode) => void;
  rows: TPickerRow[];
};

/** 「새 문서」: 무엇으로 쓸지 먼저 고르고 들어간다 */
const NewDocMenu = ({ className, children, onNew, rows }: Props) => {
  const { t } = useTranslation("boards");
  return (
    <ModeMenu className={className} label={t("docs.new")} onPick={onNew} rows={rows}>
      {children}
    </ModeMenu>
  );
};

export default NewDocMenu;
