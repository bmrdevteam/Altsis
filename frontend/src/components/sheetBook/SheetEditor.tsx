import { forwardRef, lazy, Suspense, useEffect, useImperativeHandle, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import LookButton from "components/samples/LookButton";
import LookFrame from "components/samples/LookFrame";
import { readPicture } from "components/deck/picture";
import usePickPicture from "components/drive/attach/usePickPicture";
import LinkDialog from "components/editorRibbon/LinkDialog";
import { canAutoFocusInput } from "utils/touchInput";
import { TBook } from "./book";
import type { TBookEngine } from "./bookEngine";
import { dataUrl } from "./dataUrl";
import type { TSheetDraft, TSheetPlaced } from "./sheetDraft";
import { isDarkColor, readSheetColors } from "./sheetTheme";
import type { TSheetView } from "./readSheet";
import ChartDialog from "./ChartDialog";
import SheetRibbon from "./SheetRibbon";
import SheetView from "./SheetView";
import useSheetLook from "./useSheetLook";
import useThemeStamp from "./useThemeStamp";
import style from "./sheetBook.module.scss";

// 판을 열 때만 읽는다
const SheetLookPanel = lazy(() => import("components/samples/SheetLookPanel"));

export type TSheetEditorHandle = {
  /** 지금 내용. 아직 다 열리지 않았으면 받은 책 그대로 */
  read: () => Promise<TBook>;
  /** 고치던 칸을 두고 본 지금 내용. 임시 저장이 쓴다 */
  peek: () => Promise<TBook>;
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
  /** 화면을 혼자 쓰는 시트면, 다 열린 뒤 바로 칠 수 있게 초점을 둔다 */
  focusOnOpen?: boolean;
  onEdit?: () => void;
  /** 칸에 치던 글을 Esc로 버렸다. 그 글 때문에 부른 onEdit의 수만큼 없던 일로 친다 */
  onTakeBack?: (edits: number) => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (book: TBook) => void;
};

/** 시트를 고치는 칸 */
const SheetEditor = forwardRef<TSheetEditorHandle, Props>(({ book, focusOnOpen = false, onEdit, onTakeBack, onClose }, ref) => {
  const { t } = useTranslation("editor");
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<TBookEngine | null>(null);
  const onEditRef = useRef(onEdit);
  onEditRef.current = onEdit;
  const onTakeBackRef = useRef(onTakeBack);
  onTakeBackRef.current = onTakeBack;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const edited = useRef(false);
  const markEdited = () => {
    edited.current = true;
    onEditRef.current?.();
  };
  /** 칸에 치는 동안 알린 수와, 치기 전에 고친 것이 있었는지 */
  const typing = useRef({ marks: 0, before: false });
  const markTyping = () => {
    if (!typing.current.marks) typing.current.before = edited.current;
    typing.current.marks += 1;
    markEdited();
  };
  const endTyping = (kept: boolean) => {
    const { marks, before } = typing.current;
    typing.current.marks = 0;
    if (kept || !marks) return;
    edited.current = before;
    onTakeBackRef.current?.(marks);
  };
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [attempt, setAttempt] = useState(0);
  const [linking, setLinking] = useState(false);
  const [charting, setCharting] = useState(false);
  const themeStamp = useThemeStamp();
  const look = useSheetLook({ book, engine, ready: state === "ready" });
  const { worn, trial, shown } = look;
  const reread = useRef(look.reread);
  reread.current = look.reread;
  const onChanged = useRef(look.recheck);
  onChanged.current = look.recheck;

  useImperativeHandle(
    ref,
    () => ({
      read: async () => (engine.current ? engine.current.read() : book),
      peek: async () => engine.current?.peek().book ?? book,
      view: () => {
        const view = engine.current?.view();
        return view ? { ...view, ...(worn && { wears: worn }) } : null;
      },
      opened: () => !!engine.current || state === "failed",
      insertSheetDraft: async (draft) => {
        const placed = (await engine.current?.insertDraft(draft, worn)) ?? null;
        if (placed && draft.dress) reread.current();
        return placed;
      },
    }),
    [book, state, worn],
  );

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    let stopped = false;
    let mounted: TBookEngine | null = null;
    edited.current = false;
    setState("loading");
    import("./bookEngine")
      .then(({ mountBook }) => {
        if (stopped) return;
        mounted = mountBook({
          host: box,
          book,
          colors: readSheetColors(box),
          language: i18n.language === "en" ? "en" : "ko",
          // 손가락으로 쓰는 기기에서는 화면 키보드가 시트를 덮는다
          focusOnOpen: focusOnOpen && canAutoFocusInput(),
          onEdit: () => {
            typing.current.marks = 0;
            onChanged.current();
            markEdited();
          },
          onTyping: markTyping,
          onTypingEnd: endTyping,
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
      if (!edited.current || !report) return closing.dispose();
      closing.read().then(report).catch(console.error).finally(closing.dispose);
    };
  }, [book, attempt, focusOnOpen]);

  useEffect(() => {
    if (state === "ready" && host.current) {
      engine.current?.setDark(isDarkColor(readSheetColors(host.current).background));
    }
  }, [themeStamp, state]);

  const tools = state === "ready" ? engine.current?.tools ?? null : null;
  const picture = usePickPicture(async (image) => {
    try {
      const { bytes, ext, width, height } = await readPicture(image);
      await engine.current?.tools.addPicture({ src: dataUrl(bytes, `image/${ext}`), width, height });
    } catch (error) {
      console.error(error);
      window.alert(t("site.imageFailed"));
    }
  });
  const link = linking ? tools?.link() ?? null : null;

  return (
    <div className={style.editor}>
      <SheetRibbon tools={tools} looks={worn && <LookButton worn={worn} open={!!shown} onClick={look.toggle} />} onLink={() => setLinking(true)} onPicture={picture.pick} onChart={() => setCharting(true)} />
      {picture.layer}
      {charting && tools && <ChartDialog tools={tools} onClose={() => setCharting(false)} />}
      {linking && tools && (
        <LinkDialog
          goal={link && ("sheet" in link ? { place: link.sheet } : link)}
          places={tools.sheets()}
          onPick={(goal) => tools.setLink(goal && ("place" in goal ? { sheet: goal.place } : goal))}
          onOpen={tools.openLink}
          onClose={() => setLinking(false)}
        />
      )}
      <LookFrame
        trying={trial?.id ?? null}
        panel={
          worn &&
          shown && (
            <Suspense fallback={null}>
              <SheetLookPanel worn={worn} book={shown} onTry={look.tryOn} onPick={look.pick} onClose={look.close} />
            </Suspense>
          )
        }
      >
        <div className={style.pane}>
          <div ref={host} className={style.host} role="application" aria-label={t("mode.sheet")} />
          {trial && (
            <div className={style.trial} aria-hidden>
              <SheetView book={trial.book} />
            </div>
          )}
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
      </LookFrame>
    </div>
  );
});
SheetEditor.displayName = "SheetEditor";

export default SheetEditor;
