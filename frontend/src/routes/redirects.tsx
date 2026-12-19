/**
 * 라우터의 옛 주소·이동 처리. RouterPage가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import { useEffect } from "react";
import { Navigate, Outlet, useLocation, useParams } from "react-router-dom";

import { useAuth } from "../contexts/authContext";
import { homeSchoolId } from "utils/lastContext";
import { pendingConsentPath, pendingDraftPath } from "pages/oauth/pendingConsent";

/**
 * Hard-redirect SPA /sites/:academyId/* to backend public site URL
 * (served under /api so existing API proxies work in production).
 */
export const SitesPublicRedirect = () => {
  const { academyId } = useParams<{ academyId: string }>();
  const location = useLocation();

  useEffect(() => {
    if (!academyId) return;
    const prefix = `/sites/${academyId}`;
    let rest = location.pathname.startsWith(prefix)
      ? location.pathname.slice(prefix.length)
      : "";
    rest = rest.replace(/^\/+/, "");
    const base = (process.env.REACT_APP_SERVER_URL || "").replace(/\/$/, "");
    const target = `${base}/api/sites/${encodeURIComponent(
      academyId
    )}/public/${rest}${location.search}${location.hash}`;
    window.location.replace(target);
  }, [academyId, location.pathname, location.search, location.hash]);

  return null;
};

export const LegacyRedirect = () => {
  const { currentUser, currentSchool } = useAuth();
  const location = useLocation();

  // 로그인하러 갔던 외부 AI 앱 연결 동의가 있으면 거기로 돌아간다.
  const pendingConsent = currentUser ? pendingConsentPath() || pendingDraftPath() : "";
  if (pendingConsent) return <Navigate to={pendingConsent} replace />;

  if (currentUser?.academyId) {
    const schoolId = homeSchoolId(currentUser, currentSchool);
    if (schoolId) {
      const homePath = `/${currentUser.academyId}/${schoolId}/`;

      // If path is root "/" or just the academy slug (e.g., "/bmr"),
      // redirect to home instead of appending to avoid bad paths like /bmr/bmrhs/bmr
      const trimmedPath = location.pathname.replace(/^\/+|\/+$/g, "");
      if (!trimmedPath || trimmedPath === currentUser.academyId) {
        return <Navigate to={homePath} replace />;
      }

      const newPath = `/${currentUser.academyId}/${schoolId}${location.pathname}${location.search}${location.hash}`;
      return <Navigate to={newPath} replace />;
    }
  }

  // For unauthenticated users: if the path is a single segment (e.g., "/bmr"),
  // treat it as an academy ID and redirect to its login page
  const trimmedPath = location.pathname.replace(/^\/+|\/+$/g, "");
  if (trimmedPath && !trimmedPath.includes("/")) {
    return <Navigate to={`/${trimmedPath}/login`} replace />;
  }

  return <Navigate to="/login" replace />;
};

/**
 * Layout for top-level /admin routes (no school prefix).
 * If the user has a school, redirects to the prefixed URL.
 * If the user has no school (e.g. new academy admin), renders admin pages directly.
 */
export const AdminFallback = () => {
  const { currentUser, currentSchool } = useAuth();
  const location = useLocation();

  if (!currentUser) return <Navigate to="/login" replace />;

  // If user has a school available, redirect to the prefixed URL
  const schoolId = homeSchoolId(currentUser, currentSchool);
  if (schoolId) {
    return (
      <Navigate
        to={`/${currentUser.academyId}/${schoolId}${location.pathname}${location.search}${location.hash}`}
        replace
      />
    );
  }

  // No school — render admin pages directly (admin needs to create schools first)
  if (!["admin", "manager"].includes(currentUser.auth)) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

export function HideOnPublicApp({ children }: { children: JSX.Element }) {
  const { pathname } = useLocation();
  if (pathname.startsWith("/apps/p/") || pathname.includes("/apps/p/")) return null;
  if (pathname === "/style" || pathname.startsWith("/style/")) return null;
  // 외부 AI 앱 연결 동의는 앱에서 넘어온 한 장짜리 화면이라 메뉴를 숨긴다.
  if (pathname.startsWith("/oauth/")) return null;
  // 요청 한 건 페이지(Alter 요청함)는 개인 AI가 여는 한 장짜리 화면이다.
  if (pathname.startsWith("/inbox/")) return null;
  return children;
}
