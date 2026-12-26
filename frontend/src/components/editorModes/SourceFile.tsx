import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TSourceMode } from "./editorModes";
import { SOURCES, TSourceContent } from "./sources";
import SourceView from "./SourceView";
import useSourceFile from "./useSourceFile";
import style from "./editorModes.module.scss";

type Props = {
  mode: TSourceMode;
  /** 파일마다 다른 열쇠 */
  source: string;
  load: () => Promise<ArrayBuffer>;
  /** 읽은 원본을 다르게 그릴 때(편집). 없으면 읽기로 그린다. */
  children?: (content: TSourceContent) => ReactNode;
};

/** 저장된 원본 파일을 받아 그린다 */
const SourceFile = ({ mode, source, load, children }: Props) => {
  const { t } = useTranslation("editor");
  const state = useSourceFile(mode, source, load);
  if (state.status === "ready") return <>{children ? children(state.content) : <SourceView mode={mode} content={state.content} />}</>;
  if (state.status === "loading") return <div className={style.notice}>{t("mode.opening")}</div>;
  return (
    <div className={style.notice} role="alert">
      {t(state.reason === "format" ? SOURCES[mode].unreadable : "sheet.downloadFailed")}
      {state.reason === "download" && (
        <button type="button" className={style.retry} onClick={state.retry}>
          {t("sheet.retry")}
        </button>
      )}
    </div>
  );
};

export default SourceFile;
