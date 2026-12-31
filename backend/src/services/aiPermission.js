/**
 * 학교 AI 탭의 역할 권한 판정. Alter 입구(alter/policy/access.js)와 양식 AI(formAiChat.js)가 이 규칙 하나를 쓴다.
 * 개인 예외가 먼저고, 학교 설정이 비어 있는 학교만 예전 학기 권한(Season.aiSettings.permission)을 따른다.
 */

/** 학교 AI 탭에 스킬 설정이 있는지. */
export const hasSchoolSkillConfig = (school) =>
  !!(
    school?.aiConfig?.skills &&
    typeof school.aiConfig.skills === "object" &&
    Object.keys(school.aiConfig.skills).length > 0
  );

export const findAiPermissionException = (exceptions, user) => {
  const id = String(user?._id || "").trim();
  const login = String(user?.userId || "").trim();
  return (exceptions || []).find(
    (item) => (id && String(item.user) === id) || (login && String(item.userId) === login)
  );
};

/** 학교 설정이 권한을 정하는지(스킬 설정, 허용한 역할, 예외 가운데 하나라도 있으면). */
export const hasSchoolAiPermissionAuthority = (school) => {
  const perm = school?.aiConfig?.permission;
  return (
    hasSchoolSkillConfig(school) ||
    perm?.teacher === true ||
    perm?.student === true ||
    perm?.member === true ||
    (perm?.exceptions || []).length > 0
  );
};

/** 이 사람이 쓸 권한 표: 학교 설정, 비어 있으면 예전 학기 값. */
export const aiPermissionOf = (school, season) =>
  (hasSchoolAiPermissionAuthority(school) ? school?.aiConfig?.permission : season?.aiSettings?.permission) || {};

/** @param {"teacher"|"student"|"member"} role member는 학기에 등록되지 않은 구성원(services/schoolRole.js) */
export const isAiRoleAllowed = (school, season, role, user) => {
  const exception = findAiPermissionException(school?.aiConfig?.permission?.exceptions, user);
  return exception ? !!exception.isAllowed : aiPermissionOf(school, season)[role] === true;
};

/**
 * 활동 안의 AI 챗봇을 쓸 수 있는지. Alter를 여는 역할 권한과 따로다: 학생에게 Alter를 열지 않은 학교도 수업에서는 챗봇을 쓴다.
 * 예외 목록은 함께 따른다(보호자가 동의하지 않은 학생 한 명을 뺄 수 있다).
 * @param {string|null} role 보드 판정의 역할(services/boardAccess.js)
 */
export const isFormChatAllowed = (school, role, user) => {
  const exception = findAiPermissionException(school?.aiConfig?.permission?.exceptions, user);
  if (exception) return !!exception.isAllowed;
  return role !== "student" || school?.aiConfig?.permission?.formChat !== false;
};
