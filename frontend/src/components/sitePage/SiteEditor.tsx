import { forwardRef, lazy, Suspense, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { SITE_SANDBOX } from "components/markdown/canvas/sandboxCsp";
import { isSaveKey } from "hooks/useSaveKey";
import usePickPicture from "components/drive/attach/usePickPicture";
import LinkDialog, { TLinkGoal } from "components/editorRibbon/LinkDialog";
import CropDialog from "components/pictureCrop/CropDialog";
import { TCropRect, WHOLE } from "components/pictureCrop/cropRect";
import LookButton from "components/samples/LookButton";
import { mountSite, TSiteEngine } from "./siteEngine";
import EmbedDialog from "./EmbedDialog";
import type { TEmbedKind } from "./siteEmbed";
import SiteLiveFrame from "./SiteLiveFrame";
import SiteRibbon from "./SiteRibbon";
import SiteFind from "./SiteFind";
import SitePages from "./SitePages";
import { cropPicture } from "./siteCrop";
import { isFindKey } from "./siteFind";
import { addPage, placesOf } from "./sitePages";
import { siteWords } from "./sitePage";
import { foldImages, imageData } from "./siteImages";
import { isLiveSite } from "./siteLive";
import { wornLook } from "./siteLook";
import { parseSite } from "./readSite";
import { openSource } from "./siteSource";
import { TSiteState } from "./siteState";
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
  const [asking, setAsking] = useState<"link" | "crop" | TEmbedKind | null>(null);
  const [finding, setFinding] = useState(false);
  const [naming, setNaming] = useState<string | null>(null);
  const looks = useSiteLook({ frame, engine, site });
  /** 다시 그린 뒤 돌아갈 자리 */
  const scrolled = useRef(0);
  const shownPage = useRef<string | null>(null);

  const [given, setGiven] = useState(html);
  if (given !== html) {
    setGiven(html);
    const next = openSource(html);
    setSite(next);
    setPage(next.page());
    setCode(null);
    setRunning(null);
    setState(null);
    shownPage.current = null;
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
    // iframe 안에서 누른 것은 앱의 문서에 닿지 않는다. 이 칸을 눌렀다고 알려야 앱이 쓰는 칸을 알고, 펼친 메뉴도 접히고, Ctrl+S로 저장된다.
    view.document.addEventListener("pointerdown", () => frame.current?.dispatchEvent(new Event("pointerdown", { bubbles: true })), true);
    view.document.addEventListener(
      "keydown",
      (event) => {
        const find = isFindKey(event);
        if (!find && !isSaveKey(event)) return;
        event.preventDefault();
        if (find) return setFinding(true);
        frame.current?.dispatchEvent(new KeyboardEvent("keydown", { key: event.key, code: event.code, ctrlKey: event.ctrlKey, metaKey: event.metaKey, repeat: event.repeat, bubbles: true }));
      },
      true,
    );
    engine.current = mountSite(view, site, {
      onEdit: markEdited,
      onState: (next) => {
        shownPage.current = next.page;
        setState(next);
      },
      page: shownPage.current,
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
  const picture = usePickPicture(addImage);
  const pageTools = code === null && running === null && state;
  const pick = pageTools ? state.pick : null;
  const current = () => engine.current;
  const crop = async (rect: TCropRect) => {
    if (!pick?.crop) return;
    try {
      engine.current?.setImage(await cropPicture(site.full(pick.crop), rect), "");
    } catch (error) {
      console.error(error);
      alert(t("site.imageFailed"));
    }
  };
  const newPage = () => {
    const words = { home: t("site.homePage"), page: t("site.pageNumber", { n: (state?.pages.length || 1) + 1 }), text: siteWords().text };
    engine.current?.editPages((doc) => addPage(doc, words));
    setNaming(shownPage.current);
  };
  const places = asking === "link" ? placesOf(parseSite(site.text())) : [];
  const goal = (link: string): TLinkGoal | null => {
    if (!link.startsWith("#")) return link ? { url: link } : null;
    const place = link.slice(1);
    return places.some(({ id }) => id === place) ? { place } : { url: "" };
  };
  // 갈아입을 수 있는 문서에만 「스타일」 단추가 있다
  const worn = pageTools ? wornLook(site.text()) : null;
  const lookName = (id: string | null) => (id ? nameOf(`sample.look.${id}` as "sample.look.indigo") : t("site.look.plain"));

  return (
    <div
      className={style.editor}
      onKeyDown={(event) => {
        if (!pageTools || !isFindKey(event)) return;
        event.preventDefault();
        setFinding(true);
      }}
    >
      <SiteRibbon
        state={pageTools || null}
        engine={current}
        onImage={picture.pick}
        onEmbed={setAsking}
        onLink={() => setAsking("link")}
        onCrop={() => setAsking("crop")}
        onFind={() => setFinding(true)}
        onPage={newPage}
        canPage={worn?.kind === "page"}
        panel={{ on: panel, run: () => setPanel(!panel) }}
        looks={worn && <LookButton worn={worn.id} always open={looks.shown !== null} onClick={looks.toggle} />}
        running={running !== null || isLiveSite(code ?? site.text()) ? { on: running !== null, run: toggleRun } : null}
        phone={{ on: phone, run: () => setPhone(!phone) }}
        code={{ on: code !== null, run: toggleCode }}
      />
      {picture.layer}
      {pageTools && <SitePages pages={state.pages} page={state.page} engine={current} onAdd={newPage} naming={naming} onNaming={setNaming} />}
      {running !== null && (
        <div className={style.stage} data-phone={phone || undefined}>
          <SiteLiveFrame html={running} className={style.run} />
        </div>
      )}
      <div className={style.body}>
        {code === null ? (
          <div className={style.stage} data-phone={phone || undefined} hidden={running !== null}>
            {finding && pageTools && <SiteFind engine={current} state={state} onClose={() => setFinding(false)} />}
            <iframe ref={frame} title={t("mode.site")} sandbox={SITE_SANDBOX} srcDoc={page} onLoad={mount} />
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
      {asking === "link" && (
        <LinkDialog
          goal={goal(pick?.link ?? "")}
          places={places}
          onPick={(next) => engine.current?.setLink(!next ? "" : "url" in next ? next.url : `#${next.place}`)}
          onClose={() => setAsking(null)}
        />
      )}
      {(asking === "video" || asking === "map") && <EmbedDialog kind={asking} onPick={(html) => engine.current?.add(html)} onClose={() => setAsking(null)} />}
      {asking === "crop" && pick?.crop && <CropDialog src={pick.crop} rect={WHOLE} onPick={crop} onClose={() => setAsking(null)} />}
    </div>
  );
});
SiteEditor.displayName = "SiteEditor";

export default SiteEditor;
