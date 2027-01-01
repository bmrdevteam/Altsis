/**
 * 활동(AltForm)의 대상(members)과 작성 권한(writers) 명단의 모양을 정하는 한 곳.
 * 역할 묶음의 목록을 파일마다 적어 두면 새 역할이 어딘가에서 빠진다(보드에는 학부모 묶음이 있는데 활동에서는 저장할 때 버려졌다).
 */

/** 활동의 대상으로 고를 수 있는 역할 묶음. 보드 멤버의 묶음과 같다. */
export const FORM_MEMBER_GROUPS = Object.freeze(["manager", "teacher", "student", "parent"]);

/** 작성 권한으로 고를 수 있는 역할 묶음. 작성 권한은 모든 응답을 보므로 학부모 전체에게는 열지 않는다. */
export const FORM_WRITER_GROUPS = Object.freeze(["manager", "teacher", "student"]);

/**
 * groups 또는 users가 있으면 보드 상속이 아니라 이 양식만 지정.
 * @param {Object|undefined|null} access
 * @returns {boolean}
 */
export const isAccessListCustom = (access) =>
  !!access && (FORM_MEMBER_GROUPS.some((group) => access.groups?.[group] === true) || (access.users || []).length > 0);

const normalizeAccess = (access, allowed) => {
  if (!access) return undefined;
  const list = {
    groups: Object.fromEntries(allowed.map((group) => [group, !!access.groups?.[group]])),
    users: (access.users || [])
      .filter((u) => u && (u.user || u.userId))
      .map((u) => ({ user: u.user, userId: u.userId, userName: u.userName })),
  };
  return isAccessListCustom(list) ? list : undefined;
};

/** 저장용 대상. 따로 정하지 않았으면 undefined(보드 멤버를 따름). */
export const normalizeFormMembers = (access) => normalizeAccess(access, FORM_MEMBER_GROUPS);

/** 저장용 작성 권한. 따로 정하지 않았으면 undefined(보드 작성자를 따름). */
export const normalizeFormWriters = (access) => normalizeAccess(access, FORM_WRITER_GROUPS);
