/**
 * 사용자 정보를 누가 어디까지 보는지 한 곳에서 정한다.
 *
 * 사용자 조회 API(GET /users, /users/:_id, /users/current)는 모두 이 규칙을 거쳐 응답을 만든다.
 * 예전에는 로그인만 확인하고 계정 문서를 통째로 돌려줘서, 화면이 쓰지 않는 항목까지 넓게 나갔다.
 *
 * 보는 범위는 세 가지다.
 * - "full": 계정 관리 항목까지(등급·연락처·로그인 연결). 본인, 소유자, 아카데미 관리자,
 *   그리고 대상이 속한 학교 가운데 하나라도 관리하는 학교 관리자.
 *   학교 상세 「사용자」 탭과 관리자 › 사용자 화면이 이 범위를 쓴다.
 * - "directory": 같은 학교 구성원끼리 고르기·초대에 쓰는 항목만(이름·아이디·사진·활성 여부·같은 학교 소속).
 *   보드 초대, 글 읽기 권한, 양식 예외 사용자 고르기가 이 범위를 쓴다. 채팅 사용자 검색(chats/users)과 같은 범위다.
 * - null: 볼 수 없다. 같은 학교에 속하지 않은 일반 구성원끼리.
 *
 * 어떤 범위든 비밀번호(모델에서 이미 빠짐)와 예전 구글 작업공간 토큰(workspace)은 내보내지 않는다.
 * 아카데미 경계(다른 아카데미는 소유자만)는 utils/academyScope.js가 먼저 본다.
 */

import { findSchoolMembership, isSchoolManager, schoolLevelOf } from "./schoolManager.js";
import { isParentAccount } from "../services/parentAccess.js";

export const USER_VIEW = Object.freeze({ FULL: "full", DIRECTORY: "directory" });

/** 어떤 범위에서도 응답에 넣지 않는 항목. */
const NEVER_SENT = ["password", "workspace"];

const idText = (value) => (value == null ? "" : String(value._id ?? value));

const schoolRefOf = (membership) => membership?.school ?? membership?.schoolId;

const toPlain = (doc) =>
  doc && typeof doc.toObject === "function" ? doc.toObject() : { ...doc };

const isAcademyWide = (viewer) =>
  viewer?.auth === "owner" || viewer?.auth === "admin";

/**
 * viewer가 target 계정을 어디까지 보는지.
 * @param {object} viewer req.user
 * @param {object} target User 문서(또는 lean 객체)
 * @returns {"full"|"directory"|null}
 */
export const userViewLevel = (viewer, target) => {
  if (!viewer || !target) return null;
  if (viewer._id != null && idText(viewer._id) === idText(target._id)) {
    return USER_VIEW.FULL;
  }
  if (isAcademyWide(viewer)) return USER_VIEW.FULL;

  const memberships = Array.isArray(target.schools) ? target.schools : [];
  const refs = memberships.map(schoolRefOf).filter((ref) => ref != null);
  if (refs.some((ref) => isSchoolManager(viewer, ref))) return USER_VIEW.FULL;
  if (refs.some((ref) => findSchoolMembership(viewer, ref))) {
    return USER_VIEW.DIRECTORY;
  }
  return null;
};

/**
 * 고르기·초대용 한 줄. 소속은 viewer와 같은 학교만, 학교 관리 여부는 그 학교 기준으로 풀어 적는다
 * (계정 등급 auth를 내보내지 않아도 화면의 isSchoolManager가 같은 답을 낸다).
 */
const directoryRow = (viewer, user) => ({
  _id: user._id,
  userId: user.userId,
  userName: user.userName,
  profile: user.profile,
  isActive: user.isActive,
  schools: (Array.isArray(user.schools) ? user.schools : [])
    .filter((membership) => findSchoolMembership(viewer, schoolRefOf(membership)))
    .map((membership) => ({
      school: membership.school,
      schoolId: membership.schoolId,
      schoolName: membership.schoolName,
      schoolAuth: isSchoolManager(user, schoolRefOf(membership))
        ? "manager"
        : "member",
    })),
});

/**
 * viewer에게 보낼 사용자 한 명. 볼 수 없으면 null.
 * @param {object} viewer req.user
 * @param {object} target User 문서(또는 lean 객체)
 * @param {"full"|"directory"|null} [level] 이미 정했으면 넘긴다
 */
export const userForViewer = (viewer, target, level = userViewLevel(viewer, target), { schoolRef } = {}) => {
  if (!level || !target) return null;
  const user = toPlain(target);
  if (level === USER_VIEW.FULL) {
    for (const key of NEVER_SENT) delete user[key];
    // 화면도 서버 판정과 같은 값을 받는다: 저장된 표시가 남은 관리자를 학부모 화면으로 보내지 않는다.
    if (user.isParent) user.isParent = isParentAccount(user);
    // 학교 목록(sid)이면 그 학교에서의 등급을 붙인다. 계정 등급 auth만으로는 학교 관리자가 멤버로 보인다.
    if (schoolRef != null && schoolRef !== "") user.schoolLevel = schoolLevelOf(user, schoolRef);
    return user;
  }
  return directoryRow(viewer, user);
};

/**
 * 목록을 viewer 범위로: 볼 수 없는 사람은 빼고, 보이는 사람은 범위에 맞는 항목만.
 * @param {{ schoolRef?: unknown }} [options] 학교 목록이면 그 학교 — 전체 범위 줄에 schoolLevel을 붙인다
 */
export const usersForViewer = (viewer, targets = [], options = {}) =>
  targets.map((target) => userForViewer(viewer, target, undefined, options)).filter(Boolean);

/**
 * 사용자 목록을 어디서 찾을지. 아카데미 전체 목록은 소유자·아카데미 관리자만,
 * 학교 목록(sid)은 그 학교에 속한 사람(관리자는 어느 학교든)만 연다.
 * @returns {{ query: object } | { status: 403 }}
 */
export const userListScope = (viewer, sid) => {
  const hasSid = sid != null && sid !== "";
  if (isAcademyWide(viewer)) {
    return { query: hasSid ? { "schools.school": sid } : {} };
  }
  if (!hasSid || typeof sid !== "string") return { status: 403 };
  if (!findSchoolMembership(viewer, sid)) return { status: 403 };
  return { query: { "schools.school": sid } };
};
