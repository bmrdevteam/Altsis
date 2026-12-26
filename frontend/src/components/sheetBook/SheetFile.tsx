import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { TBook } from "./book";
import SheetView from "./SheetView";
import useBook from "./useBook";
import style from "./sheetBook.module.scss";

type Props = {
  /** 파일마다 다른 열쇠 */
  source: string;
  load: () => Promise<ArrayBuffer>;
  /** 읽은 책을 다르게 그릴 때(편집). 없으면 읽기 표로 그린다. */
  children?: (book: TBook) => ReactNode;
};

/** 저장된 시트 파일을 받아 그린다 */
const SheetFile = ({ source, load, children }: Props) => {
  const { t } = useTranslation("editor");
  const state = useBook(source, load);
  if (state.status === "ready") return <>{children ? children(state.book) : <SheetView book={state.book} />}</>;
  if (state.status === "loading") return <div className={style.notice}>{t("sheet.loading")}</div>;
  return (
    <div className={style.notice} role="alert">
      {t(state.reason === "format" ? "sheet.formatFailed" : "sheet.downloadFailed")}
      {state.reason === "download" && (
        <button type="button" className={style.retry} onClick={state.retry}>
          {t("sheet.retry")}
        </button>
      )}
    </div>
  );
};

export default SheetFile;
