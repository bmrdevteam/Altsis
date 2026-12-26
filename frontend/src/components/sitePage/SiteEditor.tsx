import {
  ChangeEvent,
  forwardRef,
  lazy,
  MouseEvent,
  Suspense,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import LinkInsertDialog from "components/markdown/LinkInsertDialog";
import { mountSite, TSiteEngine, TSiteState } from "./siteEngine";
import { foldImages, imageData } from "./siteImages";
import { frameSite, SITE_BLOCKS, siteBlock, siteWords, TSiteBlock } from "./sitePage";
import { SITE_COLORS } from "./siteStyle";
import style from "./sitePage.module.scss";

const CanvasCodeEditor = lazy(() => import("components/markdown/canvas/CanvasCodeEditor"));

export type TSiteEditorHandle = { read: () => Promise<string> };

type Props = {
  /** 열 문서. 다른 문서로 바뀌면 새로 연다. */
  html: string;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (html: string) => void;
};

const TEXT_BLOCKS = ["p", "h1", "h2", "h3"] as const;

/** 홈페이지를 그 자리에서 고치는 칸 */
const SiteEditor = forwardRef<TSiteEditorHandle, Props>(({ html, onEdit, onClose }, ref) => {
  const { t } = useTranslation("editor");
  const frame = useRef<HTMLIFrameElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const engine = useRef<TSiteEngine | null>(null);
  /** 연 문서. 코드에서 돌아오면 고친 코드로 새로 연다. */
  const [opened, setOpened] = useState(html);
  const [code, setCode] = useState<string | null>(null);
  const unfold = useRef((text: string) => text);
  const [state, setState] = useState<TSiteState | null>(null);
  const [phone, setPhone] = useState(false);
  const [linking, setLinking] = useState(false);
  const [coloring, setColoring] = useState(false);
  const source = useMemo(() => frameSite(opened), [opened]);

  const [given, setGiven] = useState(html);
  if (given !== html) {
    setGiven(html);
    setOpened(html);
    setCode(null);
  }

  const now = () => (code === null ? null : unfold.current(code)) ?? engine.current?.read() ?? opened;
  const latest = useRef({ now, onEdit, onClose });
  latest.current = { now, onEdit, onClose };
  const edited = useRef(false);
  const markEdited = () => {
    edited.current = true;
    latest.current.onEdit?.();
  };

  useImperativeHandle(ref, () => ({ read: async () => latest.current.now() }), []);

  const close = () => {
    engine.current?.dispose();
    engine.current = null;
  };
  // 문서가 화면에서 떨어지기 전에 읽는다
  useLayoutEffect(
    () => () => {
      if (edited.current) latest.current.onClose?.(latest.current.now());
      engine.current?.dispose();
      engine.current = null;
    },
    [],
  );

  const addImage = async (image: File) => {
    try {
      engine.current?.setImage(await imageData(image), image.name.replace(/\.[^.]+$/, ""));
    } catch (error) {
      console.error(error);
      alert(t("site.imageFailed"));
    }
  };
  const mount = () => {
    const doc = frame.current?.contentDocument;
    if (!doc?.body) return;
    close();
    engine.current = mountSite(doc, { onEdit: markEdited, onState: setState, onImage: addImage });
  };
  const toggleCode = () => {
    if (code === null) {
      const folded = foldImages(now());
      unfold.current = folded.unfold;
      setCode(folded.code);
      close();
      setState(null);
    } else {
      setOpened(now());
      setCode(null);
    }
  };
  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const image = event.target.files?.[0];
    event.target.value = "";
    if (image) void addImage(image);
  };

  /** 단추를 눌러도 글에서 고른 자리를 잃지 않게 */
  const keepSelection = (event: MouseEvent) => event.preventDefault();
  const button = (label: string, icon: string, run?: () => void, extra: { on?: boolean; off?: boolean } = {}) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={extra.on}
      disabled={extra.off}
      onMouseDown={keepSelection}
      onClick={run}
    >
      <Svg type={icon as any} width="18px" height="18px" />
    </button>
  );
  const pageTools = code === null && state;
  const section = pageTools ? state.section : null;

  return (
    <div className={style.editor}>
      <div className={style.tools} role="toolbar" aria-label={t("site.tools")}>
        {pageTools && (
          <>
            {button(t("site.undo"), "undo", () => engine.current?.undo(), { off: !state.canUndo })}
            {button(t("site.redo"), "redo", () => engine.current?.redo(), { off: !state.canRedo })}
            <select
              aria-label={t("site.block")}
              value={TEXT_BLOCKS.includes(state.block as any) ? state.block : "p"}
              onChange={(event) => engine.current?.setBlock(event.target.value)}
            >
              {TEXT_BLOCKS.map((tag) => (
                <option key={tag} value={tag}>
                  {t(`site.${tag}`)}
                </option>
              ))}
            </select>
            {button(t("site.bold"), "bold", () => engine.current?.bold(), { on: state.bold })}
            {button(t("site.link"), "link", () => setLinking(true), { on: !!state.link })}
            {button(t("site.image"), "image", () => file.current?.click())}
            <select
              aria-label={t("site.add")}
              value=""
              onChange={(event) => engine.current?.addSection(siteBlock(event.target.value as TSiteBlock, siteWords()))}
            >
              <option value="" hidden>
                {t("site.add")}
              </option>
              {SITE_BLOCKS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`site.blocks.${kind}`)}
                </option>
              ))}
            </select>
            <span className={style.colors} onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setColoring(false)}>
              <button
                type="button"
                title={t("site.color")}
                aria-label={t("site.color")}
                aria-expanded={coloring}
                onClick={() => setColoring(!coloring)}
              >
                <i style={{ background: state.color || SITE_COLORS[0] }} />
              </button>
              {coloring && (
                <span className={style.palette} role="group" aria-label={t("site.color")}>
                  {SITE_COLORS.map((color) => (
                    <button
                      key={color}
                      type="button"
                      aria-label={color}
                      aria-pressed={color === (state.color || SITE_COLORS[0])}
                      onMouseDown={keepSelection}
                      onClick={() => {
                        setColoring(false);
                        engine.current?.setColor(color);
                      }}
                    >
                      <i style={{ background: color }} />
                    </button>
                  ))}
                </span>
              )}
            </span>
          </>
        )}
        <span className={style.spacer} />
        {code === null && button(t("site.phone"), "phone", () => setPhone(!phone), { on: phone })}
        {button(t("site.code"), "code", toggleCode, { on: code !== null })}
        <input ref={file} type="file" accept="image/*" hidden onChange={chooseImage} />
      </div>
      {code === null ? (
        <div className={style.stage} data-phone={phone || undefined}>
          <iframe ref={frame} title={t("mode.site")} sandbox={SITE_SANDBOX} srcDoc={source} onLoad={mount} />
          {section && (
            <div className={style.sectionTools} style={{ top: Math.max(6, section.top + 6) }} role="toolbar" aria-label={t("site.section")}>
              {state?.photo && button(t("site.changeImage"), "image", () => file.current?.click())}
              {section.repeats && button(t("site.more"), "plus", () => engine.current?.repeat(1))}
              {section.repeats && button(t("site.less"), "minus", () => engine.current?.repeat(-1))}
              {button(t("site.up"), "arrowUp", () => engine.current?.moveSection(-1), { off: section.first })}
              {button(t("site.down"), "arrowDown", () => engine.current?.moveSection(1), { off: section.last })}
              {button(t("site.copy"), "copy", () => engine.current?.copySection())}
              {button(t("site.remove"), "trash", () => engine.current?.removeSection())}
            </div>
          )}
        </div>
      ) : (
        <Suspense fallback={null}>
          <CanvasCodeEditor
            language="html"
            value={code}
            ariaLabel={t("site.code")}
            onChange={(next) => {
              setCode(next);
              if (next !== code) markEdited();
            }}
          />
        </Suspense>
      )}
      {linking && (
        <LinkInsertDialog
          initialUrl={state?.link}
          hasExistingLink={!!state?.link}
          onSubmit={(url) => engine.current?.setLink(url)}
          onRemove={() => engine.current?.setLink("")}
          onClose={() => setLinking(false)}
        />
      )}
    </div>
  );
});
SiteEditor.displayName = "SiteEditor";

export default SiteEditor;
