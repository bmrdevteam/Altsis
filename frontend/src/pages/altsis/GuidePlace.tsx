import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import Guide from "pages/guide/Index";
import { GUIDE_DOC_QUERY } from "pages/guide/guidePath";
import { LegacyRedirect } from "routes/redirects";
import AltsisPages from "./Index";

/** 안내 자리(/guide). 문서를 가리키는 주소(?doc=)면 그 문서를, 아니면 Altsis 페이지를 연다 */
const GuidePlace = () => (new URLSearchParams(useLocation().search).has(GUIDE_DOC_QUERY) ? <Guide /> : <AltsisPages />);

/** 홈 화면에 설치한 앱은 쓰던 사람이 연 것이라 소개를 거치지 않는다 */
const isInstalledApp = () => Boolean(window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone);

/** 맨 앞 주소(/). 로그인했으면 제 학교로, 아니면 Altsis의 첫 페이지 */
export const FrontDoor = () => {
  const { currentUser } = useAuth();
  if (currentUser) return <LegacyRedirect />;
  return isInstalledApp() ? <Navigate to="/login" replace /> : <AltsisPages />;
};

export default GuidePlace;
