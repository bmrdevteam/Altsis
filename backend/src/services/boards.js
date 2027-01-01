/**
 * Board Service namespace
 * @namespace Services.BoardService
 */

import { isParentAccount } from "./parentAccess.js";
import { Registration, User } from "../models/index.js";
import {
  isSeasonScopedBoard,
  canBypassSeasonRegistration,
  grantsSchoolAffiliationAccess,
} from "../utils/boardSeasonScope.js";
import { isAccessListCustom } from "../utils/formAccess.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { sentence } from "../messages/sentences.js";
import { loadSchoolTimeZone } from "./academyTimeZone.js";
import { buildSeasonRoleIndex, pickCurrentRegistration, resolveBoardSeasonRole, seasonKey } from "./boardSeasonRoles.js";

export * from "./boardSeasonRoles.js";

export {
  isSeasonScopedBoard,
  canBypassSeasonRegistration,
  grantsSchoolAffiliationAccess,
};

/**
 * altBoardRole Map/plain object에서 사용자 역할 조회
 * @param {Object} board
 * @param {string} userOid - user._id 문자열
 * @returns {"admin"|"writer"|"respondent"|undefined}
 */
export const lookupAltBoardRole = (board, userOid) => {
  if (!board?.altBoardRole || !userOid) return undefined;
  return typeof board.altBoardRole.get === "function"
    ? board.altBoardRole.get(userOid)
    : board.altBoardRole[userOid];
};

/**
 * 작성자 추가 시 altBoardRole 승격 결과 (admin 유지)
 * @param {"admin"|"writer"|"respondent"|undefined|null} existingRole
 * @returns {"admin"|"writer"}
 */
export const nextAltRoleOnAddWriter = (existingRole) => {
  if (existingRole === "admin") return "admin";
  return "writer";
};

/**
 * 작성자 제거 시 altBoardRole 갱신 결과
 * @param {"admin"|"writer"|"respondent"|undefined|null} existingRole
 * @param {boolean} remainsMember - members.users에 남아 있는지
 * @returns {"admin"|"respondent"|null} null이면 맵에서 삭제
 */
export const nextAltRoleOnRemoveWriter = (existingRole, remainsMember) => {
  if (!remainsMember) return null;
  if (existingRole === "admin") return "admin";
  return "respondent";
};

/**
 * 사람 하나를 보드에서 뺀다: 멤버 명단, 작성자 명단, 보드 역할(altBoardRole)을 함께.
 * 셋 가운데 하나라도 남으면 구성원으로 판정되므로(matchesBoardMembership) 빼는 일은 모두 이 함수로 한다. 저장은 부른 쪽이 한다.
 * @param {Object} board - Board 문서
 * @param {{ user?: unknown, userId: string }} person user: 사용자 _id. 모르면 명단에 적힌 것을 쓴다.
 */
export const removeBoardPerson = (board, { user, userId }) => {
  const isPerson = (u) => u.userId === userId;
  const listed = [...(board.members?.users || []), ...(board.writers?.users || [])].find(isPerson);
  for (const list of ["members", "writers"]) {
    if (!board[list]?.users) continue;
    board[list].users = board[list].users.filter((u) => !isPerson(u));
    board.markModified(list);
  }
  const oid = user ?? listed?.user;
  if (oid && board.altBoardRole) {
    board.altBoardRole.delete(String(oid));
    board.markModified("altBoardRole");
  }
};

const boardSchoolRef = (board) => board?.school || board?.schoolId;

const assignedSchoolUserQuery = (board) => {
  const or = [];
  if (board?.schoolId) or.push({ "schools.schoolId": board.schoolId });
  if (board?.school) or.push({ "schools.school": board.school });
  return or.length ? { $or: or } : null;
};

const toMemberUser = (u) => ({
  user: u._id,
  userId: u.userId,
  userName: u.userName,
});

/** 학원 관리자와 그 학교의 관리자 */
export const loadSchoolManagers = async (academyId, board) => {
  const schoolRef = boardSchoolRef(board);
  const query = assignedSchoolUserQuery(board);
  const [admins, assigned] = await Promise.all([
    User(academyId).find({ auth: "admin" }).lean(),
    query
      ? User(academyId).find(query).lean()
      : Promise.resolve([]),
  ]);
  const byId = new Map();
  for (const u of [...admins, ...assigned]) {
    byId.set(String(u._id), u);
  }
  return [...byId.values()].filter((u) => isSchoolManager(u, schoolRef));
};

const pushUniqueMember = (users, u) => {
  if (!u?.userId) return;
  if (users.some((x) => x.userId === u.userId)) return;
  users.push(toMemberUser(u));
};

/**
 * 보드 관리 권한 확인 (해당 학교 관리자, 보드 생성자, 또는 altBoardRole admin)
 * @memberof Services.BoardService
 * @function canManageBoard
 *
 * @param {Object} board - 게시판 문서
 * @param {Object} user - 사용자 객체
 *
 * @returns {boolean} 관리 권한 여부
 */
export const canManageBoard = (board, user) => {
  if (isSchoolManager(user, boardSchoolRef(board))) return true;
  if (!user?._id) return false;
  const userId = user._id?.toString?.() || String(user._id);
  if (board?.creator) {
    const creatorId =
      board.creator?.toString?.() || String(board.creator);
    if (creatorId === userId) return true;
  }
  return lookupAltBoardRole(board, userId) === "admin";
};

/**
 * 시즌 보드의 해당 시즌에 활성화된 Registration이 있는지 확인
 * @param {string} academyId
 * @param {Object} board
 * @param {Object} user - { _id } 또는 user ObjectId
 * @returns {Promise<boolean>}
 */
export const hasActiveSeasonRegistration = async (academyId, board, user) => {
  if (!isSeasonScopedBoard(board)) return true;
  const userId = user._id ?? user;
  const registration = await Registration(academyId).findOne({
    user: userId,
    schoolId: board.schoolId,
    season: board.season,
    isActivated: true,
  });
  return !!registration;
};

/**
 * 시즌 보드 접근 가능 여부 (규칙 B + 운영 예외)
 * @param {string} academyId
 * @param {Object} board
 * @param {Object} user
 * @returns {Promise<boolean>}
 */
export const canAccessSeasonBoard = async (academyId, board, user) => {
  if (!isSeasonScopedBoard(board)) return true;
  if (canBypassSeasonRegistration(board, user)) return true;
  return hasActiveSeasonRegistration(academyId, board, user);
};

// ============================================================
// 새 멤버 기반 권한 시스템
// ============================================================

/**
 * 보드 멤버 데이터 가져오기 (하위호환: members 없으면 permissionRead에서 변환)
 * @param {Object} board - 게시판 문서
 * @returns {Object} { groups: { manager, teacher, student }, users: [] }
 */
const resolveBoardMembers = (board) => {
  if (board.members?.groups) return board.members;
  // 레거시 폴백: permissionRead → members 변환
  if (board.permissionRead) {
    return {
      groups: {
        manager: board.permissionRead.manager ?? true,
        teacher: board.permissionRead.teacher ?? true,
        student: board.permissionRead.student ?? true,
      },
      users: (board.permissionRead.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({ user: e.user, userId: e.userId, userName: e.userName })),
    };
  }
  return { groups: { manager: true, teacher: true, student: true }, users: [] };
};

/**
 * 보드 작성자 데이터 가져오기 (하위호환: writers 없으면 permissionWrite에서 변환)
 * @param {Object} board - 게시판 문서
 * @returns {Object} { groups: { manager, teacher, student }, users: [] }
 */
const resolveBoardWriters = (board) => {
  if (board.writers?.groups) return board.writers;
  // 레거시 폴백: permissionWrite → writers 변환
  if (board.permissionWrite) {
    return {
      groups: {
        manager: board.permissionWrite.manager ?? true,
        teacher: board.permissionWrite.teacher ?? true,
        student: board.permissionWrite.student ?? false,
      },
      users: (board.permissionWrite.exceptions || [])
        .filter((e) => e.isAllowed)
        .map((e) => ({ user: e.user, userId: e.userId, userName: e.userName })),
    };
  }
  return { groups: { manager: true, teacher: true, student: false }, users: [] };
};

/**
 * 보드 멤버십 공통 판정
 * @param {Object} board
 * @param {Object} user
 * @param {string|null} role - 현재 시즌에서의 역할
 * @param {{ staffBypass?: boolean }} [options]
 *   staffBypass: admin/manager 전체 통과 (상세·API 접근용).
 *   목록에는 false로 두어 실제 멤버십만 노출한다.
 * @returns {boolean}
 */
const matchesBoardMembership = (
  board,
  user,
  role,
  { staffBypass = false } = {}
) => {
  if (staffBypass && isSchoolManager(user, boardSchoolRef(board))) {
    return true;
  }

  if (
    board.creator &&
    (board.creator.equals?.(user._id) ||
      String(board.creator) === String(user._id))
  ) {
    return true;
  }

  // 기본 보드(공지사항)는 전체 접근 허용
  if (board.isDefault) return true;

  const userOid = user._id?.toString?.() || String(user._id);
  if (lookupAltBoardRole(board, userOid)) return true;

  const members = resolveBoardMembers(board);

  // 개별 초대 사용자 확인
  if (members.users?.some((u) => u.userId === user.userId)) return true;

  // 그룹 멤버십 확인
  if (isSchoolManager(user, boardSchoolRef(board)) && members.groups?.manager) return true;
  if (role === "teacher" && members.groups?.teacher) return true;
  if (role === "student" && members.groups?.student) return true;
  if (role === "parent" && members.groups?.parent) return true;

  // 규칙 A: 시즌 role이 없을 때만, 학교 소속이면 학교 보드 접근.
  // role을 아는 사용자는 위의 역할별 그룹 설정만 따른다. 교사 그룹만 켠 보드가 학생에게 열리지 않게 한다.
  // 학부모 전용 계정은 학교 구성원이 아니므로 이 규칙에 들지 않는다(학부모 그룹이 켜진 보드만 본다).
  if (
    !role &&
    !isParentAccount(user) &&
    grantsSchoolAffiliationAccess(board, user, members.groups)
  ) {
    return true;
  }

  return false;
};

/**
 * 사용자가 보드 멤버인지 확인 (목록 필터용)
 * admin/manager도 실제 멤버십·생성·기본 보드 기준으로만 목록에 포함한다.
 * @memberof Services.BoardService
 * @function isBoardMemberAsUser
 *
 * @param {Object} board - 게시판 문서
 * @param {Object} user - 사용자 객체
 * @param {string|null} role - 현재 시즌에서의 역할
 *
 * @returns {boolean}
 */
export const isBoardMemberAsUser = (board, user, role) => {
  return matchesBoardMembership(board, user, role, { staffBypass: false });
};

/**
 * 활동·양식용 Alt Board 역할.
 * 명시적 altBoardRole이 있으면 그대로 쓰고, 없으면 실제 보드 멤버를 respondent로 본다.
 * 학교 manager/admin 스태프 우회만으로는 역할을 주지 않는다.
 *
 * @param {Object} board
 * @param {Object} user
 * @param {string|null} [schoolRole] teacher|student|manager
 * @returns {"admin"|"writer"|"respondent"|null}
 */
export const resolveAltBoardRole = (board, user, schoolRole = null) => {
  if (!user?._id) return null;
  if (user.auth === "admin") return "admin";
  const userOid = user._id?.toString?.() || String(user._id);
  if (board?.creator) {
    const creatorId =
      board.creator?.toString?.() || String(board.creator);
    if (creatorId === userOid) return "admin";
  }
  const explicit = lookupAltBoardRole(board, userOid);
  if (explicit) return explicit;
  if (isBoardMemberAsUser(board, user, schoolRole)) return "respondent";
  return null;
};

/**
 * 사용자가 보드 멤버인지 확인 (상세·API 접근용)
 * admin/manager는 상세 URL·API로 모든 보드에 접근 가능하다.
 * @memberof Services.BoardService
 * @function isBoardMember
 *
 * @param {Object} board - 게시판 문서
 * @param {Object} user - 사용자 객체
 * @param {string|null} role - 현재 시즌에서의 역할
 *
 * @returns {boolean}
 */
export const isBoardMember = (board, user, role) => {
  return matchesBoardMembership(board, user, role, { staffBypass: true });
};

/**
 * 사용자가 보드 작성 권한이 있는지 확인
 * @memberof Services.BoardService
 * @function isBoardWriter
 *
 * @param {Object} board - 게시판 문서
 * @param {Object} user - 사용자 객체
 * @param {string|null} role - 현재 시즌에서의 역할
 *
 * @returns {boolean}
 */
export const isBoardWriter = (board, user, role) => {
  if (isSchoolManager(user, boardSchoolRef(board))) return true;
  if (
    board.creator &&
    (board.creator.equals?.(user._id) ||
      String(board.creator) === String(user._id))
  ) {
    return true;
  }

  // Alt Board: altBoardRole의 admin/writer는 작성 권한
  if (board.altBoardRole) {
    const userOid = user._id.toString();
    const altRole =
      typeof board.altBoardRole.get === "function"
        ? board.altBoardRole.get(userOid)
        : board.altBoardRole[userOid];
    if (altRole === "admin" || altRole === "writer") return true;
  }

  const writers = resolveBoardWriters(board);

  // 개별 작성 권한 사용자 확인
  if (writers.users?.some((u) => u.userId === user.userId)) return true;

  if (role && role !== "manager" && writers.groups?.[role]) return true;

  return false;
};

/**
 * 교사·학생 그룹으로 보드에 들어오는 사람. 접근 판정(isBoardMemberAsUser)을 그대로 써서, 목록과 실제로 볼 수 있는 사람이 같게 한다.
 * 역할은 학기 보드면 그 학기, 아니면 보고 있는 학기의 역할이고, 그 학기 등록이 없으면 현재 시즌의 역할이다.
 * @param {string} academyId
 * @param {Object} board
 * @param {string|ObjectId|null} seasonId
 * @returns {Promise<Array>} User 문서들
 */
const loadRoleGroupMembers = async (academyId, board, seasonId) => {
  // 학부모 전용 계정은 학교 구성원이 아니다. 교사·학생 그룹을 켰다고 학부모가 딸려 들어오지 않게 한다.
  const [schoolUsers, registrations, timeZone] = await Promise.all([
    User(academyId)
      .find({ "schools.schoolId": board.schoolId, isParent: { $ne: true } })
      .select("_id userId userName auth schools")
      .lean(),
    Registration(academyId)
      .find({ schoolId: board.schoolId, isActivated: true })
      .select("user season role period")
      .lean(),
    loadSchoolTimeZone(academyId),
  ]);
  const byUser = new Map();
  for (const reg of registrations) {
    const key = String(reg.user);
    if (!byUser.has(key)) byUser.set(key, []);
    byUser.get(key).push(reg);
  }
  const now = new Date();
  return schoolUsers.filter((u) => {
    const mine = byUser.get(String(u._id)) || [];
    const { roleBySeason } = buildSeasonRoleIndex(mine);
    const currentRole =
      (seasonId && roleBySeason.get(seasonKey(seasonId))) ||
      pickCurrentRegistration(mine, now, timeZone)?.role ||
      null;
    return isBoardMemberAsUser(board, u, resolveBoardSeasonRole(board, roleBySeason, currentRole));
  });
};

/**
 * 보드 멤버 사용자 목록 조회
 * @memberof Services.BoardService
 * @function getBoardMembers
 *
 * @param {string} academyId - 아카데미 ID
 * @param {Object} board - 게시판 문서
 * @param {string} [seasonId] - 특정 학기 ID (전달 시 해당 학기 사용자만 반환)
 *
 * @returns {Promise<Array>} 멤버 사용자 목록 [{user, userId, userName, role?, grade?, group?}]
 */
export const getBoardMembers = async (academyId, board, seasonId) => {
  const users = [];
  const effectiveSeasonId =
    seasonId || (isSeasonScopedBoard(board) ? board.season : null);

  // 기본 보드(공지사항): 전체 학교 구성원 반환
  if (board.isDefault) {
    const adminsAndManagers = await loadSchoolManagers(academyId, board);
    for (const u of adminsAndManagers) {
      pushUniqueMember(users, u);
    }

    const regQuery = { schoolId: board.schoolId, isActivated: true };
    if (effectiveSeasonId) regQuery.season = effectiveSeasonId;
    const registrations = await Registration(academyId).find(regQuery);
    for (const reg of registrations) {
      if (!users.some((u) => u.userId === reg.userId)) {
        users.push({ user: reg.user, userId: reg.userId, userName: reg.userName });
      }
    }

  } else {
    // Alt Board: altBoardRole에서 멤버 해석
    if (board.altBoardRole && board.altBoardRole.size > 0) {
      const userOids = Array.from(board.altBoardRole.keys());
      const userData = await User(academyId)
        .find({ _id: { $in: userOids } })
        .select("_id userId userName")
        .lean();

      for (const u of userData) {
        users.push({ user: u._id, userId: u.userId, userName: u.userName });
      }
    }

    // 일반 멤버도 포함 (altBoardRole과 중복 제거)
    const members = resolveBoardMembers(board);

    for (const u of members.users || []) {
      if (!users.some((x) => x.userId === u.userId)) {
        users.push({ user: u.user, userId: u.userId, userName: u.userName });
      }
    }

    if (members.groups?.manager) {
      const mgrs = await loadSchoolManagers(academyId, board);
      for (const u of mgrs) {
        pushUniqueMember(users, u);
      }
    }

    if (members.groups?.teacher || members.groups?.student) {
      for (const u of await loadRoleGroupMembers(academyId, board, effectiveSeasonId)) {
        pushUniqueMember(users, u);
      }
    }

    // 학부모 그룹: 그 학교(시즌 보드면 그 학기)에 학부모로 등록된 사람
    if (members.groups?.parent) {
      const parentQuery = { schoolId: board.schoolId, role: "parent", isActivated: true };
      if (isSeasonScopedBoard(board)) parentQuery.season = board.season;
      else if (effectiveSeasonId) parentQuery.season = effectiveSeasonId;
      const parentRegistrations = await Registration(academyId)
        .find(parentQuery)
        .select("user userId userName")
        .lean();
      for (const reg of parentRegistrations) {
        pushUniqueMember(users, { _id: reg.user, userId: reg.userId, userName: reg.userName });
      }
    }
  }

  // 기본 보드도 시즌 없이 학교 소속자를 멤버 목록에 포함
  if (board.isDefault && !isSeasonScopedBoard(board)) {
    const schoolUsers = await User(academyId)
      .find({ "schools.schoolId": board.schoolId })
      .select("_id userId userName")
      .lean();
    for (const u of schoolUsers) {
      if (!users.some((x) => x.userId === u.userId)) {
        users.push({
          user: u._id,
          userId: u.userId,
          userName: u.userName,
        });
      }
    }
  }

  // 시즌 보드(규칙 B): 해당 시즌 Registration과 교집합
  if (isSeasonScopedBoard(board)) {
    const seasonForFilter = board.season;
    const registrations = await Registration(academyId)
      .find({
        schoolId: board.schoolId,
        season: seasonForFilter,
        isActivated: true,
      })
      .select("user userId")
      .lean();
    const registeredUserIds = new Set(
      registrations.map((r) => r.user.toString())
    );
    // admin/manager/creator는 교집합 밖에서도 유지(운영)
    const opsUsers = await loadSchoolManagers(academyId, board);
    const opsIds = new Set(opsUsers.map((u) => u._id.toString()));
    if (board.creator) opsIds.add(board.creator.toString());

    for (let i = users.length - 1; i >= 0; i--) {
      const uid = users[i].user?.toString?.() ?? String(users[i].user);
      if (!registeredUserIds.has(uid) && !opsIds.has(uid)) {
        users.splice(i, 1);
      }
    }
  }

  // 프로필 이미지·학기 역할/학년/그룹
  if (users.length > 0) {
    const userOids = users.map((u) => u.user);
    const profileData = await User(academyId)
      .find({ _id: { $in: userOids } })
      .select("_id profile auth")
      .lean();
    const profileMap = new Map(
      profileData.map((u) => [
        u._id.toString(),
        { profile: u.profile || null, auth: u.auth || "member" },
      ])
    );

    const regQuery = {
      schoolId: board.schoolId,
      isActivated: true,
      user: { $in: userOids },
    };
    if (effectiveSeasonId) {
      regQuery.season = effectiveSeasonId;
    }
    const registrations = await Registration(academyId)
      .find(regQuery)
      .select("user role group grade")
      .lean();
    const filledScore = (r) =>
      (r.role ? 1 : 0) + (r.grade ? 1 : 0) + (r.group ? 1 : 0);
    const regByUser = new Map();
    for (const reg of registrations) {
      const key = reg.user.toString();
      const prev = regByUser.get(key);
      if (!prev || filledScore(reg) >= filledScore(prev)) {
        regByUser.set(key, reg);
      }
    }

    for (const u of users) {
      const uid = u.user.toString();
      const profile = profileMap.get(uid);
      u.profile = profile?.profile || null;
      u.auth = profile?.auth || "member";
      const reg = regByUser.get(uid);
      if (!reg) continue;
      if (reg.role) u.role = reg.role;
      if (reg.grade) u.grade = reg.grade;
      if (reg.group) u.group = reg.group;
    }
  }

  return users;
};

const pushUniqueApprover = (out, seen, user) => {
  if (!user?.userId || seen.has(user.userId)) return;
  seen.add(user.userId);
  out.push({
    user: user.user,
    userId: user.userId,
    userName: user.userName || user.userId,
  });
};

const memberMatchesFormWriterGroup = (member, groups, schoolRef) => {
  if (!groups) return false;
  if (groups.manager && isSchoolManager(member, schoolRef)) {
    return true;
  }
  return !!(member.role && groups[member.role]);
};

/**
 * 결재 지정 단계 후보.
 * 양식 작성 권한이 지정되면 그 명단(+켜진 역할 칩).
 * 아니면 보드 작성자(altBoardRole writer, writers.users) + 보드 관리자(admin, 생성자).
 * @param {Object|null|undefined} form
 * @param {Object} board
 * @param {Array} [members]
 * @returns {Array<{user, userId, userName}>}
 */
export const resolveFormApprovalCandidates = (form, board, members = []) => {
  const out = [];
  const seen = new Set();

  if (isAccessListCustom(form?.writers)) {
    for (const user of form.writers.users || []) {
      pushUniqueApprover(out, seen, user);
    }
    const groups = form.writers.groups || {};
    if (groups.manager || groups.teacher || groups.student) {
      for (const member of members) {
        if (memberMatchesFormWriterGroup(member, groups, boardSchoolRef(board))) {
          pushUniqueApprover(out, seen, member);
        }
      }
    }
    return out;
  }

  for (const user of resolveBoardWriters(board).users || []) {
    pushUniqueApprover(out, seen, user);
  }
  for (const member of members) {
    const oid =
      member?.user?.toString?.() ||
      (member?.user ? String(member.user) : "");
    const role = lookupAltBoardRole(board, oid);
    if (role === "admin" || role === "writer") {
      pushUniqueApprover(out, seen, member);
    }
  }
  if (board?.creatorId) {
    pushUniqueApprover(out, seen, {
      user: board.creator,
      userId: board.creatorId,
      userName: board.creatorName || board.creatorId,
    });
  }
  return out;
};

/**
 * 회람 후보는 보드 멤버. 결재 후보는 양식 없이 보드 작성자+관리자만.
 */
export const getBoardWorkflowCandidates = async (
  academyId,
  board,
  seasonId
) => {
  const circulationCandidates = await getBoardMembers(
    academyId,
    board,
    seasonId
  );
  return {
    approvalCandidates: resolveFormApprovalCandidates(
      null,
      board,
      circulationCandidates
    ),
    circulationCandidates,
  };
};

/**
 * permission 객체를 기반으로 사용자 목록 조회 (게시글 permissionRead용)
 * @param {string} academyId
 * @param {Object} board - 게시판 문서 (schoolId 참조)
 * @param {Object} permission - { groups: { manager, teacher, student }, users: [] }
 * @returns {Promise<Array>}
 */
const getUsersByPermission = async (academyId, board, permission) => {
  const users = [];

  // 1. 개별 사용자 추가
  for (const u of permission.users || []) {
    users.push({ user: u.user, userId: u.userId, userName: u.userName });
  }

  const adminsAndManagers = await loadSchoolManagers(academyId, board);
  for (const u of adminsAndManagers) {
    pushUniqueMember(users, u);
  }

  return users;
};

/**
 * 게시글 열람 대상 사용자 목록 조회
 * @memberof Services.BoardService
 * @function getPostReaders
 *
 * @param {string} academyId
 * @param {Object} board - 게시판 문서
 * @param {Object} post - 게시글 문서
 *
 * @returns {Promise<Array>} 열람 대상 사용자 목록
 */
export const getPostReaders = async (academyId, board, post) => {
  // 새 구조: permissionRead
  if (post.permissionRead?.groups) {
    return getUsersByPermission(academyId, board, post.permissionRead);
  }

  // permissionRead 없으면 전체 멤버
  if (!post.targetAudience || post.targetAudience.type === "all") {
    return getBoardMembers(academyId, board);
  }

  // 레거시 폴백: targetAudience
  return filterUsersByTargetAudience(academyId, board, post.targetAudience);
};

/**
 * 게시글 permissionRead가 보드 멤버 범위 내인지 검증
 * groups는 UI가 없어 무시하고 users만 검사한다.
 * @memberof Services.BoardService
 * @function validatePostPermission
 *
 * @param {Object} board - 게시판 문서
 * @param {Object} postPermission - { groups: { manager, teacher, student }, users: [] }
 *
 * @returns {{ valid: boolean, message?: string }}
 */
export const validatePostPermission = (board, postPermission) => {
  if (!postPermission) return { valid: true };

  const users = postPermission.users;
  if (!Array.isArray(users) || users.length === 0) {
    return { valid: false, ...sentence("readTargetRequired") };
  }

  // default 보드: 멤버가 학교 전체라 sync 전개 불가 → 형식만 검사
  if (board.isDefault) {
    for (const u of users) {
      if (!u?.userId) {
        return { valid: false, ...sentence("readTargetInvalid") };
      }
    }
    return { valid: true };
  }

  const allowedUserIds = new Set();
  if (board.creatorId) allowedUserIds.add(board.creatorId);

  const members = resolveBoardMembers(board);
  for (const u of members.users || []) {
    if (u.userId) allowedUserIds.add(u.userId);
  }

  const writers = resolveBoardWriters(board);
  for (const u of writers.users || []) {
    if (u.userId) allowedUserIds.add(u.userId);
  }

  for (const u of users) {
    if (!u?.userId) {
      return { valid: false, ...sentence("readTargetInvalid") };
    }
    if (allowedUserIds.has(u.userId)) continue;

    // altBoardRole만 있는 멤버 (members.users 미동기화)
    const oid = u.user?.toString?.() || (u.user ? String(u.user) : "");
    if (oid && lookupAltBoardRole(board, oid)) continue;

    return { valid: false, ...sentence("readTargetMembersOnly") };
  }

  return { valid: true };
};

/**
 * 사용자가 게시글을 볼 수 있는지 확인
 * @memberof Services.BoardService
 * @function canUserSeePost
 *
 * @param {Object} post - 게시글 문서
 * @param {Object} user - 사용자 객체
 * @param {string|null} role - 현재 시즌에서의 역할
 *
 * @returns {boolean}
 */
export const canUserSeePost = (post, user, role) => {
  // 비공개는 작성자만 (시스템 admin/보드 관리자도 제외)
  if (post.isDraft) {
    return (
      post.author?.equals?.(user._id) || post.authorId === user.userId
    );
  }

  // admin은 항상 볼 수 있음
  if (user.auth === "admin") return true;

  // 작성자 본인은 항상 볼 수 있음
  if (post.author?.equals?.(user._id) || post.authorId === user.userId) {
    return true;
  }

  // 새 구조: permissionRead (개별 사용자만 체크)
  if (post.permissionRead?.users) {
    const perm = post.permissionRead;

    // 개별 사용자 확인
    if (perm.users?.some((u) => u.userId === user.userId)) return true;

    return false;
  }

  // permissionRead 없으면 전체 공개
  // 레거시 폴백: targetAudience
  const ta = post.targetAudience;
  if (!ta || ta.type === "all") return true;

  if (ta.type === "custom") {
    return ta.users?.some(
      (u) => u.userId === user.userId || u.user?.equals?.(user._id)
    );
  }

  if (ta.type === "manager") {
    const boardLike =
      post.board && typeof post.board === "object" ? post.board : post;
    return isSchoolManager(user, boardSchoolRef(boardLike));
  }

  return role === ta.type;
};

// ============================================================
// 하위호환용 - 기존 함수 (레거시 데이터 처리)
// ============================================================

/**
 * @deprecated isBoardMember/isBoardWriter 사용
 */
export const hasBoardPermission = (board, permissionType, user, role) => {
  if (permissionType === "read") return isBoardMember(board, user, role);
  if (permissionType === "write") return isBoardWriter(board, user, role);
  // comment → 멤버이면 가능
  return isBoardMember(board, user, role);
};

/**
 * @deprecated getBoardMembers 사용
 */
export const getUsersWithReadPermission = async (academyId, board) => {
  return getBoardMembers(academyId, board);
};

/**
 * @deprecated getPostReaders 사용
 */
export const filterUsersByTargetAudience = async (
  academyId,
  board,
  targetAudience
) => {
  if (!targetAudience || targetAudience.type === "all") {
    return getBoardMembers(academyId, board);
  }

  const users = [];

  if (targetAudience.type === "custom" && targetAudience.users) {
    return targetAudience.users;
  }

  if (targetAudience.type === "manager") {
    const managers = await loadSchoolManagers(academyId, board);
    for (const u of managers) {
      pushUniqueMember(users, u);
    }
    return users;
  }

  // teacher/student
  const boardMembers = resolveBoardMembers(board);
  const registrations = await Registration(academyId).find({
    schoolId: board.schoolId,
    isActivated: true,
    role: targetAudience.type,
  });

  for (const reg of registrations) {
    if (boardMembers.groups?.[targetAudience.type]) {
      users.push({ user: reg.user, userId: reg.userId, userName: reg.userName });
    }
  }

  return users;
};
