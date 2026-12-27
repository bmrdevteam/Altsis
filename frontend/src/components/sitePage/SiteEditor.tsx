import { ChangeEvent, forwardRef, lazy, Suspense, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import Svg from "assets/svg/Svg";
import LinkInsertDialog from "components/markdown/LinkInsertDialog";
import SiteButton, { keepSelection } from "./SiteButton";
import { mountSite, TSiteEngine } from "./siteEngine";
import SiteFloatBar from "./SiteFloatBar";
import SiteLiveFrame from "./SiteLiveFrame";
import { foldImages, imageData } from "./siteImages";
import { SITE_BLOCKS, SITE_ELEMENTS, siteBlock, siteElement, siteWords, TSiteBlock, TSiteElement } from "./sitePage";
import { isLiveSite } from "./siteLive";
import { wornLook } from "./siteLook";
import { openSource } from "./siteSource";
import { TSiteState } from "./siteState";
import { SITE_COLORS } from "./siteStyle";
import SiteStylePanel from "./SiteStylePanel";
import useSiteLook from "./useSiteLook";
import style from "./sitePage.module.scss";

const CanvasCodeEditor = lazy(() => import("components/markdown/canvas/CanvasCodeEditor"));
const SiteLookPanel = lazy(() => import("components/samples/SiteLookPanel"));

export type TSiteEditorHandle = {
  read: () => Promise<string>;
  /** 지금 문서 */
  html: () => string;
  /** 여는 일이 끝났는가 */
  opened: () => boolean;
  /** 문서를 통째로 바꾼다. 코드나 실행 화면이 열려 있으면 null. 돌려주는 함수는 바꾸기 전으로 되돌리고, 그 뒤로 고쳤으면 false */
  rewrite: (html: string) => (() => boolean) | null;
};

type Props = {
  /** 열 문서. 다른 문서로 바뀌면 새로 연다. */
  html: string;
  onEdit?: () => void;
  /** 고친 뒤 칸이 사라질 때 마지막 내용을 넘긴다 */
  onClose?: (html: string) => void;
};

/** 홈페이지를 그 자리에서 고치는 칸. 고치는 엔진은 이음오피스의 것이다(ieum/NOTICE). */
const SiteEditor = forwardRef<TSiteEditorHandle, Props>(({ html, onEdit, onClose }, ref) => {
  const { t } = useTranslation("editor");
  const { t: nameOf } = useTranslation("boards");
  const frame = useRef<HTMLIFrameElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const engine = useRef<TSiteEngine | null>(null);
  const [site, setSite] = useState(() => openSource(html));
  /** iframe에 그린 문서. 고칠 때마다 바꾸지 않고, 처음과 스타일이 달라졌을 때만 새로 연다. */
  const [page, setPage] = useState(() => site.page());
  const [code, setCode] = useState<string | null>(null);
  /** 스크립트를 돌려 보고 있는 문서 */
  const [running, setRunning] = useState<string | null>(null);
  const unfold = useRef((text: string) => text);
  const [state, setState] = useState<TSiteState | null>(null);
  const [phone, setPhone] = useState(false);
  const [panel, setPanel] = useState(false);
  const [linking, setLinking] = useState(false);
  const [coloring, setColoring] = useState(false);
  const looks = useSiteLook({ frame, engine, site });
  /** 다시 그린 뒤 돌아갈 자리 */
  const scrolled = useRef(0);

  const [given, setGiven] = useState(html);
  if (given !== html) {
    setGiven(html);
    const next = openSource(html);
    setSite(next);
    setPage(next.page());
    setCode(null);
    setRunning(null);
    setState(null);
  }

  const now = () => (code === null ? (engine.current?.read() ?? site.full(site.text())) : unfold.current(code));
  const rewrite: TSiteEditorHandle["rewrite"] = (next) => {
    if (code !== null || running !== null || !engine.current) return null;
    looks.close();
    engine.current.settle();
    const before = site.text();
    engine.current.rewrite(next);
    const after = site.text();
    return () => {
      engine.current?.settle();
      if (!engine.current || site.text() !== after) return false;
      if (before !== after) engine.current.undo();
      return true;
    };
  };
  // 코드나 실행 화면이면 기다려도 열리지 않는다
  const opened = () => !!engine.current || code !== null || running !== null;
  const latest = useRef({ now, opened, rewrite, onEdit, onClose });
  latest.current = { now, opened, rewrite, onEdit, onClose };
  const edited = useRef(false);
  const markEdited = () => {
    edited.current = true;
    latest.current.onEdit?.();
  };

  useImperativeHandle(ref, () => ({ read: async () => latest.current.now(), html: () => latest.current.now(), opened: () => latest.current.opened(), rewrite: (next) => latest.current.rewrite(next) }), []);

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
  useLayoutEffect(() => () => site.dispose(), [site]);

  const addImage = async (image: File) => {
    try {
      engine.current?.setImage(await imageData(image), image.name.replace(/\.[^.]+$/, ""));
    } catch (error) {
      console.error(error);
      alert(t("site.imageFailed"));
    }
  };
  const mount = () => {
    const view = frame.current?.contentWindow;
    if (!view?.document.body) return;
    close();
    view.scrollTo(0, scrolled.current);
    scrolled.current = 0;
    // iframe 안에서 누른 것은 앱의 문서에 닿지 않는다. 이 칸을 눌렀다고 알려야 앱이 쓰는 칸을 알고, 펼친 메뉴도 접힌다.
    view.document.addEventListener("pointerdown", () => frame.current?.dispatchEvent(new Event("pointerdown", { bubbles: true })), true);
    engine.current = mountSite(view, site, {
      onEdit: markEdited,
      onState: setState,
      onImage: addImage,
      onRedraw: () => {
        scrolled.current = view.scrollY;
        setPage(site.page());
      },
    });
  };
  const toggleCode = () => {
    looks.close();
    if (code === null) {
      engine.current?.settle();
      const folded = foldImages(now());
      unfold.current = folded.unfold;
      setCode(folded.code);
      close();
      setState(null);
    } else {
      site.replace(now());
      setPage(site.page());
      setCode(null);
    }
  };
  const toggleRun = () => {
    looks.close();
    engine.current?.settle();
    setRunning(running === null ? now() : null);
  };
  const chooseImage = (event: ChangeEvent<HTMLInputElement>) => {
    const image = event.target.files?.[0];
    event.target.value = "";
    if (image) void addImage(image);
  };
  const insert = (kind: string) => {
    if (SITE_BLOCKS.includes(kind as TSiteBlock)) engine.current?.addSection(siteBlock(kind as TSiteBlock, siteWords()));
    else engine.current?.add(siteElement(kind as TSiteElement, siteWords()), kind === "heading" || kind === "paragraph");
  };

  const pageTools = code === null && running === null && state;
  const pick = pageTools ? state.pick : null;
  const current = () => engine.current;
  // 갈아입을 수 있는 문서에만 「스타일」 단추가 있다
  const worn = pageTools ? wornLook(site.text()) : null;
  const lookName = (id: string | null) => (id ? nameOf(`sample.look.${id}` as "sample.look.indigo") : t("site.look.plain"));

  return (
    <div className={style.editor}>
      <div className={style.tools} role="toolbar" aria-label={t("site.tools")}>
        {pageTools && (
          <>
            <SiteButton label={t("site.undo")} icon="undo" off={!state.canUndo} onClick={() => engine.current?.undo()} />
            <SiteButton label={t("site.redo")} icon="redo" off={!state.canRedo} onClick={() => engine.current?.redo()} />
            <select aria-label={t("site.add")} value="" onChange={(event) => insert(event.target.value)}>
              <option value="" hidden>
                {t("site.add")}
              </option>
              <optgroup label={t("site.sections")}>
                {SITE_BLOCKS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`site.blocks.${kind}`)}
                  </option>
                ))}
              </optgroup>
              <optgroup label={t("site.elements")}>
                {SITE_ELEMENTS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`site.blocks.${kind}`)}
                  </option>
                ))}
              </optgroup>
            </select>
            <SiteButton label={t("site.image")} icon="image" onClick={() => file.current?.click()} />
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
        {worn && (
          <button
            type="button"
            className={style.looks}
            title={t("site.look.open")}
            aria-label={t("site.look.now", { name: lookName(worn.id) })}
            aria-expanded={looks.shown !== null}
            onMouseDown={keepSelection}
            onClick={looks.toggle}
          >
            <Svg type="highlightColor" width="18px" height="18px" />
            {t("site.look.title")} <b>{lookName(worn.id)}</b>
          </button>
        )}
        <span className={style.spacer} />
        {(running !== null || isLiveSite(code ?? site.text())) && (
          <SiteButton label={t("site.run")} icon="play" on={running !== null} onClick={toggleRun} />
        )}
        {code === null && (
          <span className={style.wideOnly}>
            <SiteButton label={t("site.phone")} icon="phone" on={phone} onClick={() => setPhone(!phone)} />
          </span>
        )}
        <SiteButton label={t("site.code")} icon="code" on={code !== null} off={running !== null} onClick={toggleCode} />
        <input ref={file} type="file" accept="image/*" hidden onChange={chooseImage} />
      </div>
      {running !== null && (
        <div className={style.stage} data-phone={phone || undefined}>
          <SiteLiveFrame html={running} className={style.run} />
        </div>
      )}
      <div className={style.body}>
        {code === null ? (
          <div className={style.stage} data-phone={phone || undefined} hidden={running !== null}>
            <iframe ref={frame} title={t("mode.site")} sandbox={SITE_SANDBOX} srcDoc={page} onLoad={mount} />
            {pick && !state?.dragging && looks.trying === null && (
              <SiteFloatBar
                state={state!}
                engine={current}
                onLink={() => setLinking(true)}
                onImage={() => file.current?.click()}
                panel={panel}
                onPanel={() => setPanel(!panel)}
              />
            )}
            {looks.trying && (
              <p className={style.trying} role="status">
                {t("site.look.trying", { name: lookName(looks.trying) })}
              </p>
            )}
            {pick && panel && <SiteStylePanel pick={pick} engine={current} onClose={() => setPanel(false)} />}
          </div>
        ) : (
          <Suspense fallback={null}>
            {running === null && (
              <CanvasCodeEditor
                language="html"
                value={code}
                ariaLabel={t("site.code")}
                onChange={(next) => {
                  setCode(next);
                  if (next !== code) markEdited();
                }}
              />
            )}
          </Suspense>
        )}
        {worn && looks.shown !== null && (
          <Suspense fallback={null}>
            <SiteLookPanel worn={worn} html={looks.shown} onTry={looks.tryLook} onPick={looks.setLook} onClose={looks.close} />
          </Suspense>
        )}
      </div>
      {linking && (
        <LinkInsertDialog
          initialUrl={pick?.link}
          hasExistingLink={!!pick?.link}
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
