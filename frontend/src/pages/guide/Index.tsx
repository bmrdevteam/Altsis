import i18n from "i18n";
import { MouseEvent, useLayoutEffect, useMemo, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MarkdownViewer } from "components/markdown";
import { useAuth } from "contexts/authContext";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import {
  ALTER_CHAT_SNAPSHOT_LIMITS,
  clipText,
  finalizeChatSnapshot,
} from "utils/alterChatSnapshot";
import { GUIDE_DOCS } from "./guideDocs.generated";
import {
  allowedGuideSet,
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

const ALLOWED = allowedGuideSet(GUIDE_DOCS);

const Guide = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const bodyRef = useRef<HTMLDivElement>(null);
  const { currentUser } = useAuth();

  const guideBase = guideBaseFromPathname(location.pathname);
  const fallbackKey = defaultGuidePath(currentUser?.auth);
  const queried = docKeyFromSearch(location.search, ALLOWED);
  const requestedKey = queried.present ? queried.key : fallbackKey;
  const docKey =
    requestedKey && GUIDE_DOCS[requestedKey] ? requestedKey : null;

  const toc = useMemo(
    () => parseGuideToc(GUIDE_DOCS["INDEX.md"] || "", ALLOWED),
    []
  );

  const markdown = useMemo(() => {
    if (!docKey) return "";
    return rewriteGuideMarkdownLinks(
      GUIDE_DOCS[docKey],
      docKey,
      ALLOWED,
      guideBase
    );
  }, [docKey, guideBase]);

  const pageTitle = useMemo(
    () => guideDocTitle(GUIDE_DOCS[docKey || ""] || "", "Altsis 안내"),
    [docKey]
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
        <span className={style.toc_title}>{i18n.t("pages:guide.title")}</span>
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
          <MarkdownViewer content={markdown} className={style.doc} />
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
