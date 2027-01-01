import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Guide from "pages/guide/Index";
import { GUIDE_DOC_QUERY, guideBaseFromPathname, guideHomeKey, guideHref } from "pages/guide/guidePath";
import { ALTSIS_BASE, isAltsisPageUrl, pageHref, pageOfPath, SITE_DOCS_BASE } from "./altsisPath";
import AltsisPages from "./Index";

/**
 * 안내 자리(/guide). Altsis 페이지를 열고, 문서를 가리키는 주소(?doc=)면 앱 안에서 그 문서를 연다.
 * 로그인하지 않은 사람에게는 앱이 없으므로 그 문서도 Altsis 페이지 안에서 연다(/guide/docs).
 * 학교 안 주소(/<학원>/<학교>/guide)에는 문서만 있다. 전에 쓰던 Altsis 페이지 주소는 앱 밖의 그 쪽으로 보낸다.
 */
const GuidePlace = () => {
  const { currentUser } = useAuth();
  const { pathname, search, hash } = useLocation();
  if (isAltsisPageUrl(pathname, search)) return <AltsisPages />;
  if (new URLSearchParams(search).has(GUIDE_DOC_QUERY)) return currentUser ? <Guide /> : <Navigate to={`${SITE_DOCS_BASE}${search}${hash}`} replace />;
  const page = pageOfPath(pathname);
  return <Navigate to={page ? `${pageHref(ALTSIS_BASE, page)}${hash}` : guideHref(guideBaseFromPathname(pathname), guideHomeKey(currentUser))} replace />;
};

export default GuidePlace;
