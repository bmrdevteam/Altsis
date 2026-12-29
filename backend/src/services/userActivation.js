/**
 * 사용자 계정 활성화·비활성화
 * @namespace Services.UserActivationService
 *
 * 졸업·퇴직한 사용자는 계정을 지우지 않고 비활성화한다.
 * 비활성 계정은 로그인할 수 없고(기존 세션·토큰도 막힘, accountAccess.js), 새 학기에 등록되지 않으며,
 * ALT 활성 사용자(과금) 수에서 빠진다. 기록은 그대로 남는다.
 */
import { Types } from "mongoose";
import { Academy, User } from "../models/index.js";
import { sweepSessionSockets } from "../utils/sessionSockets.js";
import { assertAltSeats } from "./entitlement.js";

/** 한 번에 바꿀 수 있는 최대 인원 */
export const MAX_BULK_ACTIVATION = 1000;

/**
 * 바꿀 수 없는 계정을 거른다: 소유자 계정, 요청한 본인.
 * @param {Array<{_id: any, auth?: string, isActive?: boolean}>} users
 * @param {any} actorId
 * @returns {{ targets: Array, skipped: Array<{ _id: string, reason: string }> }}
 */
export const partitionActivationTargets = (users, actorId) => {
  const actor = actorId == null ? "" : String(actorId);
  const targets = [];
  const skipped = [];
  for (const user of users || []) {
    const id = String(user._id);
    if (user.auth === "owner") {
      skipped.push({ _id: id, reason: "OWNER" });
    } else if (id === actor) {
      skipped.push({ _id: id, reason: "SELF" });
    } else {
      targets.push(user);
    }
  }
  return { targets, skipped };
};

/**
 * @param {unknown} ids
 * @returns {string[]|null} 유효하지 않으면 null
 */
export const normalizeUserIds = (ids) => {
  if (!Array.isArray(ids) || ids.length === 0) return null;
  if (ids.length > MAX_BULK_ACTIVATION) return null;
  const unique = [...new Set(ids.map(String))];
  if (!unique.every((id) => Types.ObjectId.isValid(id))) return null;
  return unique;
};

/**
 * @param {string} academyId
 * @param {string[]} userIds - 검증된 ObjectId 문자열
 * @param {boolean} isActive
 * @param {{ actorId?: any }} [opts]
 * @returns {Promise<{ updated: string[], skipped: Array<{ _id: string, reason: string }> }>}
 * @throws ACTIVE_USER_LIMIT (planError) 재활성화로 ALT 한도를 넘을 때
 */
export const setUsersActive = async (
  academyId,
  userIds,
  isActive,
  { actorId } = {}
) => {
  const users = await User(academyId)
    .find({ _id: { $in: userIds } })
    .select("_id auth isActive")
    .lean();

  const found = new Set(users.map((u) => String(u._id)));
  const missing = userIds
    .filter((id) => !found.has(id))
    .map((id) => ({ _id: id, reason: "NOT_FOUND" }));

  const { targets, skipped } = partitionActivationTargets(users, actorId);
  // 이미 원하는 상태인 계정은 건드리지 않는다.
  const changing = targets.filter((u) => (u.isActive !== false) !== isActive);

  if (isActive && changing.length > 0) {
    const academy = await Academy.findOne({ academyId });
    await assertAltSeats(academyId, academy, { addCount: changing.length });
  }

  if (changing.length > 0) {
    await User(academyId).updateMany(
      { _id: { $in: changing.map((u) => u._id) } },
      isActive
        ? { $set: { isActive: true } }
        : { $set: { isActive: false, deactivatedAt: new Date() } }
    );
    if (!isActive) sweepSessionSockets();
  }

  return {
    updated: changing.map((u) => String(u._id)),
    skipped: [...skipped, ...missing],
  };
};

/**
 * 주어진 사용자 중 비활성 계정의 _id 집합.
 * @param {string} academyId
 * @param {Array<any>} userIds
 * @returns {Promise<Set<string>>}
 */
export const listInactiveUserIds = async (academyId, userIds) => {
  const ids = [...new Set((userIds || []).filter(Boolean).map(String))];
  if (ids.length === 0) return new Set();
  const inactive = await User(academyId).distinct("_id", {
    _id: { $in: ids },
    isActive: false,
  });
  return new Set(inactive.map(String));
};

/**
 * 학기 등록 목록에 userActive(계정 활성 여부)를 붙인다.
 * 화면은 이 값으로 수업·보드 선택 목록에서 졸업·퇴직자를 숨기고,
 * 이미 있는 기록의 이름 표시는 그대로 둔다.
 * @param {string} academyId
 * @param {Array<object>} registrations - mongoose 문서 또는 평범한 객체
 * @returns {Promise<Array<object>>}
 */
export const annotateRegistrationsUserActive = async (
  academyId,
  registrations
) => {
  const plain = (registrations || []).map((reg) =>
    typeof reg?.toObject === "function" ? reg.toObject() : reg
  );
  const inactive = await listInactiveUserIds(
    academyId,
    plain.map((reg) => reg.user)
  );
  return plain.map((reg) => ({
    ...reg,
    userActive: !inactive.has(String(reg.user)),
  }));
};
