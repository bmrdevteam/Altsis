import i18n from "i18n";
import { MouseEvent, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { MarkdownViewer } from "components/markdown";
import { useAuth } from "contexts/authContext";
import { useHeadLink } from "pages/share/useHeadTag";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import {
  ALTER_CHAT_SNAPSHOT_LIMITS,
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "./guideDocs.generated";
import { guideDocsFor } from "./guideLocale";
import {
  allowedGuideSet,
  captionGuideImages,
  defaultGuidePath,
  docKeyFromSearch,
  guideBaseFromPathname,
  guideDocTitle,
  guideHref,
  isGuideInternalHref,
  parseGuideToc,
  queryByHashId,
  rewriteGuideMarkdownLinks,
} from "./guidePath";
import style from "./guide.module.scss";

/** 본문 글꼴. Altsis 페이지(pages/altsis)와 같다 */
const BODY_FONT = "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400&display=swap";

const ALLOWED = allowedGuideSet(GUIDE_DOCS);

const Guide = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { currentUser } = useAuth();
  useHeadLink("stylesheet", BODY_FONT);
  // 화면 언어의 문서(그 언어판이 없는 문서는 한국어). 언어가 바뀌면 화면 전체가 새로 마운트된다(i18n/I18nSync.tsx).
  const docs = useMemo(
    () => guideDocsFor(i18n.language, GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE),
    []
  );

  const guideBase = guideBaseFromPathname(location.pathname);
  const fallbackKey = defaultGuidePath(currentUser?.auth);
  const queried = docKeyFromSearch(location.search, ALLOWED);
  const requestedKey = queried.present ? queried.key : fallbackKey;
  const docKey =
    requestedKey && docs[requestedKey] ? requestedKey : null;

  const toc = useMemo(
    () => parseGuideToc(docs["INDEX.md"] || "", ALLOWED),
    [docs]
  );

  const markdown = useMemo(() => {
    if (!docKey) return "";
    return rewriteGuideMarkdownLinks(
      docs[docKey],
      docKey,
      ALLOWED,
      guideBase
    );
  }, [docs, docKey, guideBase]);

  // 화면에 그릴 글. Alter에게 주는 글(위 markdown)에는 그림 설명을 되풀이하지 않는다
  const shown = useMemo(() => captionGuideImages(markdown), [markdown]);

  const pageTitle = useMemo(
    () => guideDocTitle(docs[docKey || ""] || "", "Altsis 안내"),
    [docs, docKey]
  );

  useRegisterAlterSnapshot({
    enabled: !!currentUser && !!docKey,
    pageType: "guide",
    label: pageTitle,
    getChatSnapshot: () => {
      const body = clipText(
        markdown,
        ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS
      );
      return finalizeChatSnapshot({
        summary: `Altsis 안내 — ${pageTitle}`,
        items: [
          {
            title: pageTitle,
            fields: body ? { 내용: body } : {},
          },
        ],
        totalCount: 1,
        isPartial:
          String(markdown || "").length >
          ALTER_CHAT_SNAPSHOT_LIMITS.DOCUMENT_CHARS,
      });
    },
  });

  const goTo = (key: string) => {
    navigate(guideHref(guideBase, key));
  };

  useLayoutEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const target = queryByHashId(root, location.hash);
    if (target) {
      target.scrollIntoView({ block: "start" });
      return;
    }
    if (!location.hash) root.scrollTop = 0;
  }, [location.hash, markdown]);

  // 위쪽 그림이 늦게 뜨면 소제목이 밀려난다. 사용자가 움직이기 전까지는 그림이 뜰 때마다 그 자리로 다시 맞춘다
  useEffect(() => {
    const root = bodyRef.current;
    if (!root || !location.hash) return;
    const events = ["wheel", "touchstart", "pointerdown", "keydown"];
    const settle = () =>
      queryByHashId(root, location.hash)?.scrollIntoView({ block: "start" });
    const stop = () => {
      root.removeEventListener("load", settle, true);
      events.forEach((name) => window.removeEventListener(name, stop));
    };
    root.addEventListener("load", settle, true);
    events.forEach((name) => window.addEventListener(name, stop));
    return stop;
  }, [location.hash, markdown]);

  const onBodyClick = (event: MouseEvent<HTMLDivElement>) => {
    const anchor = (event.target as HTMLElement).closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href") || "";
    if (href.startsWith("#")) {
      event.preventDefault();
      navigate(`${location.pathname}${location.search}${href}`);
      return;
    }
    if (!isGuideInternalHref(href, guideBase)) return;
    event.preventDefault();
    try {
      const url = new URL(href, window.location.origin);
      navigate(`${url.pathname}${url.search}${url.hash || ""}`);
    } catch {
      navigate(href);
    }
  };

  return (
    <div
      className={`${style.guide_page} ${
        currentUser ? "" : style.guide_page_full
      }`}
    >
      <nav className={style.toc} aria-label={i18n.t("pages:guide.tocLabel")}>
        {/* 문서를 보다가 따라 하기·기능이 있는 Altsis 페이지로 돌아간다 */}
        <Link className={style.toc_title} to={guideBase}>
          {i18n.t("pages:guide.title")}
        </Link>
        <button
          type="button"
          className={`${style.toc_home} ${
            docKey === "INDEX.md" ? style.toc_home_active : ""
          }`}
          onClick={() => goTo("INDEX.md")}
        >
          {i18n.t("pages:guide.index")}
        </button>
        {toc.map((section) => (
          <div key={section.key} className={style.toc_section}>
            <button
              type="button"
              className={`${style.toc_section_btn} ${
                docKey === section.key ? style.toc_active : ""
              }`}
              onClick={() => goTo(section.key)}
            >
              {section.title}
            </button>
            {section.items.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`${style.toc_item} ${
                  docKey === item.key ? style.toc_active : ""
                }`}
                onClick={() => goTo(item.key)}
              >
                {item.title}
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div ref={bodyRef} className={style.body} onClick={onBodyClick}>
        {docKey ? (
          <MarkdownViewer content={shown} className={style.doc} />
        ) : (
          <div className={style.missing}>
            <p>{i18n.t("pages:guide.notFound")}</p>
            <button
              type="button"
              className={style.missing_btn}
              onClick={() => goTo(fallbackKey)}
            >
              {i18n.t("pages:guide.home")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default Guide;
