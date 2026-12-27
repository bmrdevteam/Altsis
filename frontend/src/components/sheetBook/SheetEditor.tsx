import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import { TBook } from "./book";
import type { TBookEngine } from "./bookEngine";
import type { TSheetDraft, TSheetPlaced } from "./sheetDraft";
import { isDarkColor, readSheetColors } from "./sheetTheme";
import type { TSheetView } from "./readSheet";
import useThemeStamp from "./useThemeStamp";
import style from "./sheetBook.module.scss";

export type TSheetEditorHandle = {
  /** 지금 내용. 아직 다 열리지 않았으면 받은 책 그대로 */
  read: () => Promise<TBook>;
  /** Alter가 읽는 지금 시트. 다 열리기 전에는 null */
  view: () => TSheetView | null;
  /** 여는 일이 끝났는가(열지 못한 것도 끝난 것이다) */
  opened: () => boolean;
  /** AI가 만든 초안을 넣는다. 다 열리기 전에는 null */
  insertSheetDraft: (draft: TSheetDraft) => Promise<TSheetPlaced | null>;
};

type Props = {
  /** 열 책. 다른 책으로 바뀌면 새로 연다. */
  book: TBook;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (book: TBook) => void;
};

/** 시트를 고치는 칸 */
const SheetEditor = forwardRef<TSheetEditorHandle, Props>(({ book, onEdit, onClose }, ref) => {
  const { t } = useTranslation("editor");
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<TBookEngine | null>(null);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const themeStamp = useThemeStamp();

  useImperativeHandle(
    ref,
    () => ({
      read: async () => (engine.current ? engine.current.read() : book),
      view: () => engine.current?.view() ?? null,
      opened: () => !!engine.current || state === "failed",
      insertSheetDraft: async (draft) => (engine.current ? engine.current.insertDraft(draft) : null),
    }),
    [book, state]
  );

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let stopped = false;
    let mounted: TBookEngine | null = null;
    let edited = false;
    setState("loading");
    import("./bookEngine")
      .then(({ mountBook }) => {
        if (stopped) return;
        mounted = mountBook({
          host: box,
          book,
          colors: readSheetColors(box),
          language: i18n.language === "en" ? "en" : "ko",
          onEdit: () => {
            edited = true;
            onEditRef.current?.();
          },
        });
        engine.current = mounted;
        setState("ready");
      })
      .catch((error) => {
        console.error(error);
        if (!stopped) setState("failed");
      });
    return () => {
      stopped = true;
      engine.current = null;
      const closing = mounted;
      const report = onCloseRef.current;
      if (!closing) return;
      if (!edited || !report) return closing.dispose();
      closing.read().then(report).catch(console.error).finally(closing.dispose);
    };
  }, [book, attempt]);

  useEffect(() => {
    if (state === "ready" && host.current) {
      engine.current?.setDark(isDarkColor(readSheetColors(host.current).background));
    }
  }, [themeStamp, state]);

  return (
    <div className={style.editor}>
      <div ref={host} className={style.host} role="application" aria-label={t("mode.sheet")} />
      {state === "loading" && <div className={style.cover}>{t("sheet.loading")}</div>}
      {state === "failed" && (
        <div className={style.cover} role="alert">
          {t("sheet.engineFailed")}
          <button type="button" className={style.retry} onClick={() => setAttempt((n) => n + 1)}>
            {t("sheet.retry")}
          </button>
        </div>
      )}
    </div>
  );
});
SheetEditor.displayName = "SheetEditor";

export default SheetEditor;
