/**
 * 사이드바 목표 위젯 노출 — 기능 OFF와 진입점 숨김을 분리한다.
 *
 * - 기능 ON: 선택 항목이 0개여도 위젯을 남겨 /goals 에서 다시 고를 수 있게 한다.
 * - 기능 OFF: 일반 구성원에게는 숨기고, 학교 관리자만 설정으로 돌아가는 진입점을 둔다.
 * - 학부모 계정: 목표는 학생과 교사의 것이라 늘 숨긴다. 서버도 학부모에게 열지 않는다(services/parentAccess.js).
 */

import { SCHOOL_TAB_HASH } from "pages/admin/schools/schoolTabs";
import { isSchoolManager, TSchoolManagerUser } from "utils/schoolManager";

export type TGoalSidebarAudience = {
  schoolId?: string;
  goalsEnabled?: boolean;
  auth?: string;
  user?: TSchoolManagerUser & { isParent?: boolean };
};

export type TGoalSidebarMode = "hidden" | "disabled" | "active";

export function isGoalsFeatureEnabled(goalsEnabled?: boolean, user?: TGoalSidebarAudience["user"]): boolean {
  return goalsEnabled !== false && !user?.isParent;
}

export function canManageSchoolGoals(
  auth?: string,
  user?: TSchoolManagerUser,
  schoolId?: string
): boolean {
  if (user) return isSchoolManager(user, schoolId);
  return auth === "admin" || auth === "manager";
}

export function goalsSidebarMode(
  params: TGoalSidebarAudience
): TGoalSidebarMode {
  if (!params.schoolId || params.user?.isParent) return "hidden";
  if (isGoalsFeatureEnabled(params.goalsEnabled)) return "active";
  if (canManageSchoolGoals(params.auth, params.user, params.schoolId)) {
    return "disabled";
  }
  return "hidden";
}

export function schoolGoalsSettingsPath(schoolId: string): string {
  return `/admin/schools/${schoolId}#${SCHOOL_TAB_HASH.goals}`;
}
