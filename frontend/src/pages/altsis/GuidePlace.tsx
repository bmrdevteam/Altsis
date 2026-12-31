import { Navigate, useLocation } from "react-router-dom";
import Guide from "pages/guide/Index";
import { GUIDE_DOC_QUERY, guideBaseFromPathname, guideHref } from "pages/guide/guidePath";
import { ALTSIS_BASE, isAltsisPageUrl, pageHref, pageOfPath } from "./altsisPath";
import AltsisPages from "./Index";

/**
 * 안내 자리(/guide). 문서를 가리키는 주소(?doc=)면 그 문서를, 아니면 Altsis 페이지를 연다.
 * 학교 안 주소(/<학원>/<학교>/guide)에는 문서만 있다. 전에 쓰던 Altsis 페이지 주소는 앱 밖의 그 쪽으로 보낸다.
 */
const GuidePlace = () => {
  const { pathname, search, hash } = useLocation();
  if (new URLSearchParams(search).has(GUIDE_DOC_QUERY)) return <Guide />;
  if (isAltsisPageUrl(pathname, search)) return <AltsisPages />;
  const page = pageOfPath(pathname);
  return <Navigate to={page ? `${pageHref(ALTSIS_BASE, page)}${hash}` : guideHref(guideBaseFromPathname(pathname), "INDEX.md")} replace />;
};

export default GuidePlace;
