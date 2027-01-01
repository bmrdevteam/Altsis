/**
 * 1:1 메시지와 사람 찾기(GET /chats/users)에서 누구를 찾고 부를 수 있는지 한 곳에서 정한다.
 * 보는 범위는 사용자 목록과 같은 규칙(utils/userVisibility.js)이다: 같은 학교 사람끼리, 관리자는 아카데미 전체.
 * 이름·아이디·사진은 늘 계정에서 읽는다(요청이 보낸 값을 쓰지 않는다).
 */

import mongoose from "mongoose";
import { Registration, Season, User } from "../models/index.js";
import { USER_VIEW, userForViewer, userListScope, userViewLevel } from "../utils/userVisibility.js";
import { NOT_PARENT_ACCOUNT, isParentAccount } from "./parentAccess.js";

const FOUND_LIMIT = 20;
const PERSON_FIELDS = "_id userId userName profile isActive auth isParent schools";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 찾은 말의 조건. 글이 아니거나 비었으면 조건이 없다. */
const textQuery = (q) => {
  if (typeof q !== "string" || !q) return null;
  const match = { $regex: escapeRegex(q), $options: "i" };
  return { $or: [{ userId: match }, { userName: match }] };
};

/**
 * @param {{ viewer: object, q?: string, sid?: string, seasonId?: string, direct?: boolean }} input
 *   seasonId만 오면 그 학기의 학교로 범위를 본다. direct: 1:1 메시지 상대 찾기(1:1을 쓰지 않는 학부모 전용 계정을 뺀다)
 * @returns {Promise<{ users: object[] } | { status: 400 | 403 }>}
 */
export const findChatPeople = async ({ viewer, q, sid, seasonId, direct = false }) => {
  const { academyId } = viewer;
  let schoolRef = sid;
  let registered = null;
  if (seasonId) {
    if (!mongoose.isValidObjectId(seasonId)) return { status: 400 };
    if (!schoolRef) {
      const season = await Season(academyId).findById(seasonId).select("school").lean();
      if (!season) return { users: [] };
      schoolRef = String(season.school);
    }
  }
  const scope = userListScope(viewer, schoolRef);
  if (scope.status) return { status: scope.status };
  if (seasonId) {
    const rows = await Registration(academyId).find({ season: seasonId }).select("user").lean();
    registered = { _id: { $in: rows.map((row) => row.user) } };
  }

  const users = await User(academyId)
    .find({
      $and: [scope.query, { _id: { $ne: viewer._id } }, registered, textQuery(q), direct ? NOT_PARENT_ACCOUNT : null].filter(Boolean),
    })
    .select(PERSON_FIELDS)
    .limit(FOUND_LIMIT)
    .lean();
  return { users: users.map((user) => userForViewer(viewer, user, USER_VIEW.DIRECTORY)) };
};

/**
 * 대화에 부를 사람들의 계정. 볼 수 없는 사람이나 학부모 전용 계정이 하나라도 있으면 null.
 * @param {{ viewer: object, userIds: unknown[] }} input
 * @returns {Promise<object[] | null>}
 */
export const loadChatPartners = async ({ viewer, userIds }) => {
  const ids = [...new Set(userIds.map((id) => String(id ?? "")))];
  if (!ids.every((id) => mongoose.isValidObjectId(id))) return null;
  const users = await User(viewer.academyId).find({ _id: { $in: ids } }).select(PERSON_FIELDS).lean();
  const allowed = users.filter((user) => userViewLevel(viewer, user) && !isParentAccount(user));
  return allowed.length === ids.length ? allowed : null;
};
