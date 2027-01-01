import { TSchool, TSchoolAiConfig } from "types/schools";
import { TAiSettings } from "types/seasons";
import { isSchoolManager, TSchoolManagerUser } from "utils/schoolManager";

type SchoolLike = Pick<TSchool, "aiEnabled" | "academyFeatures" | "aiConfig" | "aiRoleWithoutSeason">;
type SeasonLike = { aiSettings?: TAiSettings };

export const hasSchoolSkillConfig = (
  school?: Pick<SchoolLike, "aiConfig"> | null
) =>
  !!(
    school?.aiConfig?.skills &&
    typeof school.aiConfig.skills === "object" &&
    Object.keys(school.aiConfig.skills).length > 0
  );

const findAiPermissionException = (
  exceptions: TSchoolAiConfig["permission"]["exceptions"],
  userId?: string | null
) => {
  const id = String(userId || "").trim();
  if (!id) return undefined;
  return (exceptions || []).find(
    (item) => String(item.user) === id || String(item.userId) === id
  );
};

/** 학교 AI 탭이 권한 권위인지 (스킬 설정 또는 역할 Y) */
export const hasSchoolAiPermissionAuthority = (
  school?: Pick<SchoolLike, "aiConfig"> | null
) => {
  if (typeof school?.aiConfig?.setBySchool === "boolean") return school.aiConfig.setBySchool;
  const perm = school?.aiConfig?.permission;
  return (
    hasSchoolSkillConfig(school) ||
    perm?.teacher === true ||
    perm?.student === true ||
    (perm?.exceptions || []).length > 0
  );
};

export const resolveAiRolePermission = (
  school: Pick<SchoolLike, "aiConfig"> | null | undefined,
  season: SeasonLike | null | undefined,
  role: "teacher" | "student",
  userId?: string | null
) => {
  const useSchoolPerm = hasSchoolAiPermissionAuthority(school);
  const schoolPerm = school?.aiConfig?.permission as
    | TSchoolAiConfig["permission"]
    | undefined;
  const seasonPerm = season?.aiSettings?.permission;
  // 서버(resolveChatContext)와 같이 개인 예외가 역할 설정보다 먼저다.
  const exception = findAiPermissionException(schoolPerm?.exceptions, userId);
  if (exception) return !!exception.isAllowed;
  if (role === "teacher") {
    return useSchoolPerm ? !!schoolPerm?.teacher : !!seasonPerm?.teacher;
  }
  return useSchoolPerm ? !!schoolPerm?.student : !!seasonPerm?.student;
};

/** 활동 안의 AI 챗봇을 쓸 수 있는지(서버 services/aiPermission.js isFormChatAllowed와 같은 규칙) */
export const canUseFormAiChat = (
  school?: SchoolLike | null,
  role?: string | null,
  userId?: string | null
) => {
  if (school?.aiEnabled === false || school?.academyFeatures?.aiEnabled === false) return false;
  if (role === "student" && school?.academyFeatures?.studentAiClosed) return false;
  const permission = school?.aiConfig?.permission;
  const exception = findAiPermissionException(permission?.exceptions, userId);
  if (exception) return !!exception.isAllowed;
  return role !== "student" || permission?.formChat !== false;
};

/** 네비 Alter 아이콘 표시 여부 */
export const canShowAlter = (
  school?: SchoolLike | null,
  season?: SeasonLike | null,
  opts?: {
    role?: string | null;
    auth?: string | null;
    userId?: string | null;
    user?: TSchoolManagerUser;
    schoolId?: unknown;
  }
) => {
  if (school?.aiEnabled === false) return false;
  if (school?.academyFeatures?.aiEnabled === false) return false;
  // 등록된 학기가 없으면 서버가 정한 값을 따른다(학기 없이 일정·보드를 쓰는 학교).
  if (!opts?.role && school?.aiRoleWithoutSeason) return true;
  const isStaffAuth = opts?.user
    ? isSchoolManager(opts.user, opts.schoolId)
    : opts?.auth === "admin" ||
      opts?.auth === "manager" ||
      opts?.auth === "owner";
  const role: "teacher" | "student" =
    opts?.role === "teacher" || isStaffAuth ? "teacher" : "student";
  // 학생은 학원 소유자가 학생 모드를 켰고 학교 AI 권한에서 학생을 허용할 때만.
  const features = school?.academyFeatures;
  if (role === "student" && (features?.studentAiClosed || features?.alterStudentModeEnabled !== true)) {
    return false;
  }
  return resolveAiRolePermission(school, season, role, opts?.userId);
};

/**
 * Alter를 학생 모드로 쓰는지. 패널이 에이전트 대화만 보여 줄 때 쓴다.
 * 학기 등록을 아직 못 읽었으면 학생으로 보지 않는다(교사가 잠깐 학생 화면을 보지 않게).
 */
export const isAlterStudent = (opts?: {
  role?: string | null;
  user?: TSchoolManagerUser;
  schoolId?: unknown;
}) =>
  !(opts?.user && isSchoolManager(opts.user, opts.schoolId)) &&
  opts?.user?.auth !== "owner" &&
  (opts?.role === "student" || opts?.user?.auth === "student");

/** 양식에 aiChat 항목을 추가할 수 있는지 (교사 AI 권한 + 인프라) */
export const canAuthorFormAiChat = (
  school?: SchoolLike | null,
  season?: SeasonLike | null,
  userId?: string | null
) => {
  if (school?.aiEnabled === false) return false;
  if (school?.academyFeatures?.aiEnabled === false) return false;
  if (!season && school?.aiRoleWithoutSeason) return true;
  return resolveAiRolePermission(school, season, "teacher", userId);
};
