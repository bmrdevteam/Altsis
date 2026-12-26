import type { Ref } from "react";
import { useTranslation } from "react-i18next";
import type { TBook } from "components/sheetBook/book";
import SheetEditor, { TSheetEditorHandle } from "components/sheetBook/SheetEditor";
import SheetFile from "components/sheetBook/SheetFile";
import SheetView from "components/sheetBook/SheetView";
import { useWideScreen } from "../altBoard/recordSheet/useWideScreen";
import type { TOpenedSheet } from "./usePostSheet";
import style from "./postSheet.module.scss";

type Props = {
  opened: TOpenedSheet;
  editorRef: Ref<TSheetEditorHandle>;
  onEdit: () => void;
};

/** 문서 쓰기 화면의 시트 칸. 좁은 화면에서는 읽기만 한다. */
const PostSheetPane = ({ opened, editorRef, onEdit }: Props) => {
  const { t } = useTranslation("editor");
  const wide = useWideScreen();
  const show = (book: TBook) =>
    wide ? (
      <div className={style.pane}>
        <SheetEditor ref={editorRef} book={book} onEdit={onEdit} />
      </div>
    ) : (
      <>
        <p className={style.narrow}>{t("sheet.wideOnly")}</p>
        <SheetView book={book} />
      </>
    );
  if ("book" in opened) return show(opened.book);
  return (
    <SheetFile source={opened.key} load={opened.load}>
      {show}
    </SheetFile>
  );
};

export default PostSheetPane;
