import { forwardRef, MutableRefObject, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import ribbon from "components/editorRibbon/ribbon.module.scss";
import { useRibbonHost } from "components/editorRibbon/ribbonHost";
import useVoiceDocument from "components/voice/useVoiceDocument";
import { useTheme } from "contexts/themeContext";
import HwpCover from "./HwpCover";
import { hwpBytes, THwpFile } from "./hwpFile";
import { hwpVoiceTarget, THwpDesk } from "./hwpVoice";
import { readStudio, startStudio, studioColors, studioUrl, THwpStudio } from "./hwpStudio";
import style from "./hwp.module.scss";

export type THwpEditorHandle = {
  read: () => Promise<THwpFile>;
  text: () => string;
  /** 여는 일이 끝났는가(열지 못한 것도 끝난 것이다) */
  opened: () => boolean;
};

type Props = {
  /** 열 문서. 다른 문서로 바뀌면 새로 연다. */
  file: THwpFile;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (file: THwpFile) => void;
};

/** 한글 문서를 고치는 칸. 편집기는 rhwp와 이음오피스의 것이다(frontend/hwp/NOTICE). */
const HwpEditor = forwardRef<THwpEditorHandle, Props>(({ file, onEdit, onClose }, ref) => {
  const { t } = useTranslation("editor");
  const host = useRibbonHost();
  /** 문서가 바뀌거나 다시 열 때마다 편집기를 새로 띄운다 */
  const [turn, setTurn] = useState({ file, at: 0 });
  if (turn.file !== file) setTurn({ file, at: turn.at + 1 });
  const desk = useRef<THwpEditorHandle | null>(null);
  const open = useRef<THwpDesk>({ frame: null, studio: null });
  const [ready, setReady] = useState(false);
  const [stuck, setStuck] = useState(false);
  const target = useMemo(() => hwpVoiceTarget(() => open.current, setStuck), []);
  const speaking = useVoiceDocument({ target, on: ready, notice: stuck ? t("common:voice.place") : "" });
  // 말을 넣을 자리를 누르면 기다리던 말을 넣는다
  useEffect(() => {
    const page = stuck ? open.current.frame?.contentDocument : null;
    page?.addEventListener("click", target.flush);
    return () => page?.removeEventListener("click", target.flush);
  }, [stuck, target]);
  // 다 열리지 않았으면 받은 문서 그대로
  useImperativeHandle(
    ref,
    () => ({
      read: async () => desk.current?.read() ?? file,
      text: () => desk.current?.text() ?? file.text,
      opened: () => desk.current?.opened() ?? false,
    }),
    [file],
  );
  return (
    <div className={style.editor} data-hwp-editor>
      {speaking.strip}
      <div className={style.stage}>
        <div className={`${ribbon.ribbon} ${style.bar}`}>
          <div className={ribbon.tools} role="toolbar" aria-label={t("ribbon.file")}>
            {host.file}
            <span className={ribbon.spacer} />
            {host.trail}
            {speaking.button}
          </div>
        </div>
        <Desk key={turn.at} ref={desk} open={open} onReady={setReady} file={turn.file} onEdit={onEdit} onClose={onClose} onRetry={() => setTurn({ file, at: turn.at + 1 })} />
      </div>
    </div>
  );
});
HwpEditor.displayName = "HwpEditor";

type TState = "loading" | "ready" | "failed" | "locked";

type TDeskProps = Props & { open: MutableRefObject<THwpDesk>; onReady: (ready: boolean) => void; onRetry: () => void };

const Desk = forwardRef<THwpEditorHandle, TDeskProps>(({ file, onEdit, onClose, onRetry, open: shared, onReady }, ref) => {
  const { t, i18n } = useTranslation("editor");
  const { darkModeActive, resolvedTheme, customColors } = useTheme();
  const { onPrint } = useRibbonHost();
  const frame = useRef<HTMLIFrameElement>(null);
  const studio = useRef<THwpStudio | null>(null);
  const [state, setState] = useState<TState>("loading");
  const [url] = useState(() => studioUrl(i18n.language));
  const latest = useRef({ onEdit, onClose, onPrint });
  latest.current = { onEdit, onClose, onPrint };
  const edited = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      read: async () => (studio.current ? readStudio(studio.current) : file),
      text: () => studio.current?.text() ?? file.text,
      opened: () => state !== "loading",
    }),
    [file, state],
  );

  // iframe이 화면에서 떨어지기 전에 읽는다
  useLayoutEffect(() => {
    let live = true;
    const open = async () => {
      const [bytes, opened] = await Promise.all([hwpBytes(file), startStudio(frame.current!)]);
      if (!live) return;
      await opened.open(bytes, "document");
      if (!live) return;
      studio.current = opened;
      shared.current = { frame: frame.current, studio: opened };
      opened.onEdit(() => {
        edited.current = true;
        latest.current.onEdit?.();
      });
      opened.onHostKeys({
        // 저장은 편집기를 둔 화면이 듣는다(useSaveKey)
        KeyS: () => frame.current?.dispatchEvent(new KeyboardEvent("keydown", { key: "s", code: "KeyS", ctrlKey: true, bubbles: true })),
        KeyP: () => latest.current.onPrint?.(),
      });
      setState("ready");
      onReady(true);
    };
    open().catch((error) => {
      if (!live) return;
      console.error(error);
      setState(String(error).includes("HWP_PROTECTED") ? "locked" : "failed");
    });
    return () => {
      live = false;
      const { current } = studio;
      studio.current = null;
      shared.current = { frame: null, studio: null };
      onReady(false);
      if (!current || !edited.current) return;
      try {
        latest.current.onClose?.(readStudio(current));
      } catch (error) {
        console.error(error);
      }
    };
  }, [file, shared, onReady]);

  // 화면 자판이 떠 화면이 낮아지면 고치던 칸이 가려지지 않게 데려온다. 그 안에서 글 쓰던 자리는 편집기가 데려온다.
  useEffect(() => {
    let height = window.innerHeight;
    const onResize = () => {
      if (window.innerHeight < height && document.activeElement === frame.current) frame.current?.scrollIntoView({ block: "nearest" });
      height = window.innerHeight;
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (state === "ready" && frame.current) studio.current?.theme(darkModeActive ? "dark" : "light", studioColors(frame.current));
  }, [state, darkModeActive, resolvedTheme, customColors]);

  return (
    <div className={style.desk}>
      {/* 이 기기의 글꼴 목록을 보겠다고 묻는 창이 뜨지 않게 막는다. 있는 글꼴은 묻지 않아도 그 글꼴로 그린다. */}
      <iframe ref={frame} className={style.frame} src={url} title={t("mode.hwp")} allow="local-fonts 'none'; clipboard-read; clipboard-write" data-ready={state === "ready" || undefined} />
      {state !== "ready" && <HwpCover failed={state !== "loading"} locked={state === "locked"} onRetry={onRetry} />}
    </div>
  );
});
Desk.displayName = "HwpDesk";

export default HwpEditor;
