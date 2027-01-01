/**
 * 학교 정보(GET /schools, /schools/:id)를 보는 사람에 맞춰 싣는다.
 * 학교 관리 화면이 쓰는 칸은 그 학교를 관리하는 사람만 받고, 나머지는 화면이 쓰는 만큼만 받는다:
 *  - aiConfig: 역할 권한과 내 예외, 학교가 권한을 정하는지(setBySchool). AI를 여는 단추가 이것으로 정해진다.
 *  - deletedFormArchive: 이름만. 휴지통으로 옮긴 기록 화면을 연 사람에게 그렇게 알린다.
 * 관리 화면의 AI 설정은 GET /schools/:id/ai-config가 따로 준다.
 */
import { isSchoolManagerOf } from "../utils/schoolManager.js";
import { findAiPermissionException, hasSchoolAiPermissionAuthority } from "./aiPermission.js";

const aiConfigForMember = (school, user) => {
  const { exceptions, ...roles } = school.aiConfig.permission || {};
  const mine = findAiPermissionException(exceptions, user);
  return { permission: { ...roles, exceptions: mine ? [mine] : [] }, skills: {}, setBySchool: hasSchoolAiPermissionAuthority(school) };
};

/**
 * @param {object} user req.user
 * @param {object} school 학교(문서가 아닌 값)
 */
export const schoolForViewer = (user, school) => {
  if (user?.auth === "owner" || isSchoolManagerOf(user, school._id, school.schoolId)) return school;
  return {
    ...school,
    ...(school.aiConfig ? { aiConfig: aiConfigForMember(school, user) } : {}),
    deletedFormArchive: (school.deletedFormArchive || []).map(({ label }) => ({ label })),
  };
};
