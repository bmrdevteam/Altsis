/**
 * 학부모 전용 계정인지 학기 등록으로 정하는 한곳(DB를 읽는 쪽). 규칙은 parentAccess.js의 parentAccountFromRoles다.
 *
 * User.isParent는 그 답을 적어 둔 표시일 뿐이라, 등록이나 등급이 바뀐 뒤 맞추지 않으면 어긋난다.
 *  - 등록·등급·소속을 바꾸는 길은 모두 syncParentAccountFlags를 부른다.
 *  - 남을 찾거나 부를 때(사람 찾기, 1:1 방, Alter의 받는 사람, 보드 멤버)는 표시 대신 findParentAccountIds로 본다.
 *  - 요청하는 사람 자신은 계정을 되살릴 때(accountAccess.js) settleParentAccount가 표시를 맞춘다.
 */

import { Registration, User } from "../models/index.js";
import { parentAccountFromRoles } from "./parentAccess.js";

const idText = (value) => String(value?._id ?? value ?? "");

/**
 * 이 계정들 가운데 학부모 전용 계정.
 * @param {string} academyId
 * @param {object[]} users _id·isParent·auth·schools가 있는 계정
 * @returns {Promise<Set<string>>} user._id 문자열
 */
export const findParentAccountIds = async (academyId, users) => {
  if (users.length === 0) return new Set();
  const rows = await Registration(academyId)
    .find({ user: { $in: users.map((user) => user._id) } })
    .select("user role")
    .lean();
  const roles = new Map();
  for (const { user, role } of rows) {
    const key = idText(user);
    if (roles.has(key)) roles.get(key).push(role);
    else roles.set(key, [role]);
  }
  return new Set(users.filter((user) => parentAccountFromRoles(roles.get(idText(user)), user)).map(idText));
};

/**
 * 학기 등록에 맞춰 학부모 전용 계정 표시(User.isParent)를 맞춘다.
 * 등록을 만들고·복사하고·고치고·지운 뒤, 또 관리자 등급이나 소속을 거둔 뒤 부른다.
 * @param {string} academyId
 * @param {unknown[]} userIds user._id
 */
export const syncParentAccountFlags = async (academyId, userIds) => {
  const ids = [...new Set(userIds.map(idText).filter(Boolean))];
  if (ids.length === 0) return;
  const users = await User(academyId).find({ _id: { $in: ids } }).select("isParent auth schools").lean();
  const parents = await findParentAccountIds(academyId, users);
  for (const isParent of [true, false]) {
    const wrong = users.filter((user) => parents.has(idText(user)) === isParent && (user.isParent === true) !== isParent);
    if (wrong.length > 0) {
      await User(academyId).updateMany({ _id: { $in: wrong.map((user) => user._id) } }, { $set: { isParent } });
    }
  }
};

/** 한 계정을 이만큼 지나야 다시 본다. 요청마다 등록을 읽지 않으면서, 이 서버 밖에서 바뀐 등록도 따라간다. */
const RECHECK_MS = 10 * 60 * 1000;
const checkedAt = new Map();

/**
 * 접속한 계정의 표시를 등록에 맞춘다. 받은 문서의 isParent도 함께 고친다.
 * @param {string} academyId
 * @param {object} user User 문서
 */
export const settleParentAccount = async (academyId, user) => {
  const key = `${academyId}:${idText(user)}`;
  const now = Date.now();
  if (now - (checkedAt.get(key) ?? -Infinity) < RECHECK_MS) return;
  const isParent = (await findParentAccountIds(academyId, [user])).has(idText(user));
  if (isParent !== (user.isParent === true)) {
    await User(academyId).updateOne({ _id: user._id }, { $set: { isParent } });
    user.isParent = isParent;
  }
  checkedAt.set(key, now);
};
