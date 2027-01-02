import i18n from "i18n";
import { lazy, Suspense, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useGuestLocale } from "i18n/useGuestLocale";
import { useVisitorLocale } from "i18n/visitorLocale";
import { GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE } from "pages/guide/guideDocs.generated";
import { guideDocsFor } from "pages/guide/guideLocale";
import { guideBaseFromPathname } from "pages/guide/guidePath";
import Guide from "pages/guide/Index";
import AltsisShell from "./AltsisShell";
import { isSiteDocs, pageOfPath, TAltsisPage } from "./altsisPath";
import FeaturesPage from "./FeaturesPage";
import FrontPage from "./FrontPage";
import LearnPage from "./LearnPage";
import NewsPage from "./NewsPage";
import style from "./altsis.module.scss";

/** 서류를 그리는 부품이 무겁다. 템플릿 쪽을 열 때 비로소 불러온다 */
const TemplatesPage = lazy(() => import("./templates/TemplatesPage"));

const PageBody = ({ base, page }: { base: string; page?: TAltsisPage }) => {
  // 화면 언어의 문서(그 언어판이 없는 문서는 한국어). 언어가 바뀌면 화면 전체가 새로 마운트된다
  const docs = useMemo(() => guideDocsFor(i18n.language, GUIDE_DOCS, GUIDE_DOCS_BY_LOCALE), []);
  switch (page) {
    case "features":
      return <FeaturesPage base={base} docs={docs} />;
    case "learn":
      return <LearnPage base={base} docs={docs} />;
    case "templates":
      return (
        <Suspense fallback={null}>
          <TemplatesPage base={base} />
        </Suspense>
      );
    case "news":
      return <NewsPage base={base} />;
    default:
      return <FrontPage base={base} slot={page === "start" ? "start" : "home"} />;
  }
};

/** Altsis 페이지: 첫 페이지, 기능, 따라 하기, 템플릿, 새 소식, 도입, 안내 문서. 안내 자리(/guide)에 있고, 로그인하지 않아도 열린다. 로그인했어도 앱의 메뉴 없이 연다(routes/redirects.tsx) */
const AltsisPages = () => {
  const { pathname } = useLocation();
  // 로그인 전: 여기서 고른 언어, 없으면 지난번에 고른 학원의 언어
  useGuestLocale(useVisitorLocale() ? null : undefined);
  const base = guideBaseFromPathname(pathname);
  if (isSiteDocs(pathname)) {
    return (
      <AltsisShell base={base} page="docs" title={`${i18n.t("pages:altsis.docs")} · Altsis`} framed>
        <div className={style.frame}>
          <Guide />
        </div>
      </AltsisShell>
    );
  }
  // 모르는 이름은 첫 페이지로 연다
  const page = pageOfPath(pathname) ?? undefined;
  const title = page ? `${i18n.t(`pages:altsis.${page}.name`)} · Altsis` : i18n.t("pages:altsis.home");
  return (
    <AltsisShell base={base} page={page} title={title} framed={!page || page === "start"}>
      <PageBody base={base} page={page} />
    </AltsisShell>
  );
};

export default AltsisPages;
