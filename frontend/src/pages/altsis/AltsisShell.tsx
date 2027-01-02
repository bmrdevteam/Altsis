import i18n from "i18n";
import { ReactNode, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import logo from "assets/img/altsis-logo.png";
import { useHeadLink } from "pages/share/useHeadTag";
import { guideHref } from "pages/guide/guidePath";
import LocaleSwitch from "./LocaleSwitch";
import { ALTSIS_PAGES, pageHref, SITE_DOCS_BASE, TAltsisPage } from "./altsisPath";
import style from "./altsis.module.scss";

/** 화면 글꼴과 시연 화면의 글꼴. 쓰는 글자만 나눠 받는다 */
const FONTS = [
  "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css",
  "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@400&display=swap",
];
const GITHUB = "https://github.com/bmrdevteam/altsis";
/** 개인정보 처리방침. 구글 심사에도 이 문서의 주소를 낸다 */
const PRIVACY_DOC = "getting-started/privacy-policy.md";

type TCurrent = TAltsisPage | "docs";

const PageLinks = ({ base, current }: { base: string; current?: TCurrent }) => (
  <>
    {ALTSIS_PAGES.map((page) => (
      <Link key={page} to={pageHref(base, page)} aria-current={page === current ? "page" : undefined}>
        {i18n.t(`pages:altsis.${page}.name`)}
      </Link>
    ))}
  </>
);

type Props = {
  base: string;
  /** 없으면 첫 페이지 */
  page?: TCurrent;
  title: string;
  /** 문서(첫 페이지·도입·안내 문서)를 화면 가득 넣는다. 스크롤과 아래쪽 안내는 그 문서가 맡는다 */
  framed?: boolean;
  children: ReactNode;
};

/** Altsis 페이지의 틀: 위쪽 메뉴, 내용, 아래쪽 안내 */
const AltsisShell = ({ base, page, title, framed = false, children }: Props) => {
  const { currentUser } = useAuth();
  const { hash } = useLocation();
  const body = useRef<HTMLDivElement>(null);
  useHeadLink("stylesheet", FONTS[0]);
  useHeadLink("stylesheet", FONTS[1]);

  useEffect(() => {
    const before = document.title;
    document.title = title;
    return () => {
      document.title = before;
    };
  }, [title]);
  // 쪽을 옮기면 맨 위부터. 자리(#)가 있으면 그 쪽이 옮긴다
  useEffect(() => {
    if (!hash) body.current?.scrollTo?.(0, 0);
  }, [page, hash]);

  return (
    <div className={`${style.shell} ${framed ? style.shell_framed : ""} ${page ? "" : style.shell_home}`}>
      <div className={`${style.bar} ${style.plain}`}>
        <Link className={style.brand} to={pageHref(base)}>
          <img className={style.mark} src={logo} alt="" />
          Altsis
        </Link>
        <nav className={style.menu} aria-label={i18n.t("pages:altsis.menu")}>
          <PageLinks base={base} current={page} />
          <Link to={guideHref(SITE_DOCS_BASE, "INDEX.md")} aria-current={page === "docs" ? "page" : undefined}>
            {i18n.t("pages:altsis.docs")}
          </Link>
        </nav>
        {!currentUser && <LocaleSwitch />}
        <Link className={style.login} to={currentUser ? "/" : "/login"}>
          {i18n.t(currentUser ? "pages:altsis.openApp" : "common:login.signIn")}
        </Link>
      </div>
      <div ref={body} className={`${style.body} ${page === "docs" ? "" : style.plain}`}>
        {children}
        {!framed && (
          <footer className={style.footer}>
            <p>{i18n.t("pages:altsis.example")}</p>
            <nav aria-label={i18n.t("pages:altsis.more")}>
              <a href={GITHUB} target="_blank" rel="noopener noreferrer">
                GitHub
              </a>
              <Link to={guideHref(SITE_DOCS_BASE, PRIVACY_DOC)}>{i18n.t("pages:altsis.privacy")}</Link>
            </nav>
          </footer>
        )}
      </div>
    </div>
  );
};

export default AltsisShell;
