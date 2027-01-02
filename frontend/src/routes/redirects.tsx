/**
 * 라우터의 옛 주소·이동 처리. RouterPage가 너무 커서(큰 파일 래칫) 따로 둔다.
 */
import { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../contexts/authContext";
import I18nSync from "i18n/I18nSync";
import { homeSchoolId } from "utils/lastContext";
import { hasAnySchoolManagerRole } from "utils/schoolManager";
import { isAltsisPageUrl } from "pages/altsis/altsisPath";
import { pendingTemplatePath } from "components/template/page/templateLink";
import { pendingConsentPath, pendingDraftPath } from "pages/oauth/pendingConsent";

/** 화면 언어를 맞춘다. 소개 페이지에서는 그곳에서 고른 언어가 먼저다 */
export const ScreenLocale = ({ children }: { children: ReactNode }) => {
  const { pathname, search } = useLocation();
  return <I18nSync intro={isAltsisPageUrl(pathname, search)}>{children}</I18nSync>;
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
      // 소개 페이지에서 「사용하기」를 누르고 로그인했으면 그 템플릿을 연다
      const template = pendingTemplatePath();
      if (template) return <Navigate to={`/${currentUser.academyId}/${schoolId}${template}`} replace />;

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
  if (!hasAnySchoolManagerRole(currentUser)) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
};

/** 학교와 상관없는 내 화면(설정). 학교가 있으면 학교 주소로 보내고, 없으면(플랫폼 소유자, 학교 배정 전) 그대로 연다. */
export const SchoolOptional = ({ children }: { children: JSX.Element }) => {
  const { currentUser, currentSchool } = useAuth();
  return currentUser && !homeSchoolId(currentUser, currentSchool) ? children : <LegacyRedirect />;
};

export function HideOnPublicApp({ children }: { children: JSX.Element }) {
  const { pathname, search } = useLocation();
  // Altsis 소개·따라 하기·새 소식은 앱과 따로 열리는 페이지다. 안내 문서(?doc=)는 앱 안에서 연다.
  if (isAltsisPageUrl(pathname, search)) return null;
  if (pathname.startsWith("/apps/p/") || pathname.includes("/apps/p/")) return null;
  if (pathname.startsWith("/share/")) return null;
  if (pathname === "/style" || pathname.startsWith("/style/")) return null;
  // 외부 AI 앱 연결 동의는 앱에서 넘어온 한 장짜리 화면이라 메뉴를 숨긴다.
  if (pathname.startsWith("/oauth/")) return null;
  return children;
}
