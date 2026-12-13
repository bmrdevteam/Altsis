import { useAuth } from "contexts/authContext";
import { canShowAlter } from "pages/boards/altBoard/formAiPermission";

/** 상단바를 숨기는 공개 앱 화면(RouterPage HideOnPublicApp과 같은 규칙). 거기서는 Alter 패널이 없다. */
const isPublicAppPath = (pathname: string) =>
  pathname.includes("/apps/p/") || pathname === "/style" || pathname.startsWith("/style/");

/**
 * 지금 사용자·학교·학기에서 Alter를 열 수 있는가. 상단바 Alter 버튼과 같은 판단(canShowAlter)이다.
 * 팝업 배경이 상단바 버튼을 덮어, 팝업 머리의 Alter 열기 버튼이 이것을 본다(#965).
 */
export const useAlterAvailable = (): boolean => {
  const auth = useAuth() as ReturnType<typeof useAuth> | null;
  if (!auth?.currentUser) return false;
  if (typeof window !== "undefined" && isPublicAppPath(window.location.pathname)) return false;
  const { currentSchool, currentSeason, currentRegistration, currentUser } = auth;
  return !!canShowAlter(currentSchool, currentSeason, {
    role: currentRegistration?.role,
    auth: currentUser?.auth,
    userId: currentUser?._id,
    user: currentUser,
    schoolId: currentSchool?._id,
  });
};
