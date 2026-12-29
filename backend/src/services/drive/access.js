/**
 * 자료 드라이브의 권한. 볼 수 있는지·바꿀 수 있는지는 이 파일에서만 정한다.
 *
 * 자리(space)는 둘이다.
 *  - 내 자료(`me`): 주인만. 학교 관리자도 보지 못한다. 학부모 전용 계정에는 없다.
 *  - 보드 자료(보드 id): 읽기·쓰기는 보드와 같은 판정(services/boardAccess.js), 관리는 canManageBoard.
 * 학부모 전용 계정은 보드 자료를 읽기만 한다.
 * 볼 수 없는 것은 없는 것과 똑같이 404로 답한다.
 *
 * @typedef {{ academyId: string, user: Object, features: { board: boolean, chat: boolean } }} DriveContext
 * @typedef {{ type: "user"|"board", id: string, name: string, canWrite: boolean, canManage: boolean, board?: Object }} DriveSpace
 */
import mongoose from "mongoose";
import { DriveItem } from "../../models/index.js";
import { boardAccess } from "../boardAccess.js";
import { canManageBoard } from "../boards.js";
import { findLiveBoard } from "../liveFormBoard.js";
import { resolveMaterialScope, schoolBoardOff } from "../materialScope.js";
import { isParentAccount } from "../parentAccess.js";
import { DriveError, notFound } from "./limits.js";
import { pathOf } from "./tree.js";

export const MY_SPACE = "me";
export const idText = (value) => String(value?._id ?? value ?? "");
export const isId = (value) => typeof value === "string" && /^[0-9a-f]{24}$/i.test(value) && mongoose.Types.ObjectId.isValid(value);

const mySpace = ({ user }) =>
  isParentAccount(user) ? null : { type: "user", id: idText(user), name: "", canWrite: true, canManage: true };

const boardSpace = (board, access, user) =>
  access.canRead
    ? { type: "board", id: idText(board), name: board.name, canWrite: access.canWrite && !isParentAccount(user), canManage: canManageBoard(board, user) && !isParentAccount(user), board }
    : null;

/**
 * 자리를 연다. 볼 수 없으면 404.
 * @param {DriveContext} ctx
 * @param {string} ref `me` 또는 보드 id
 * @returns {Promise<DriveSpace>}
 */
export const openSpace = async (ctx, ref) => {
  let space = null;
  if (ref === MY_SPACE) space = mySpace(ctx);
  else if (isId(ref) && ctx.features.board) {
    const board = await findLiveBoard(ctx.academyId, ref);
    if (board && !(await schoolBoardOff(ctx.academyId, board))) {
      space = boardSpace(board, await boardAccess(ctx.academyId, board, ctx.user), ctx.user);
    }
  }
  if (!space) throw notFound();
  return space;
};

/** 항목이 놓인 자리를 가리키는 값(openSpace의 ref). 남의 내 자료면 빈 글이라 열리지 않는다. */
const spaceRefOf = (item, user) => {
  if (item.spaceType === "board") return idText(item.spaceId);
  return idText(item.spaceId) === idText(user) ? MY_SPACE : "";
};

/** 화면의 왼쪽 칸에 놓이는 자리: 내 자료와, 보드 목록 화면에 보이는 보드. */
export const listSpaces = async (ctx, { schoolId, seasonId }) => {
  const me = mySpace(ctx);
  const scope = await resolveMaterialScope({
    academyId: ctx.academyId,
    user: ctx.user,
    features: { board: ctx.features.board, chat: false },
    scope: "all",
    schoolId,
    seasonId,
  });
  if (scope.error) throw new DriveError(scope.error.status, scope.error.message);
  return { me, boards: scope.boards.map(({ board, access }) => boardSpace(board, access, ctx.user)).filter(Boolean) };
};

/** 이 사람이 이 항목에 할 수 있는 일. */
export const rightsOn = (space, item, user) => {
  // 만들었거나 버린 사람이라도 지금 그 보드에 쓸 수 없으면(학기가 바뀐 경우 등) 바꾸지 못한다.
  const by = (person) => space.canWrite && Boolean(person) && idText(person) === idText(user);
  const change = space.canManage || by(item.createdBy);
  return {
    /** 이름 바꾸기·이동·버리기·「함께 편집」 켜기 */
    change,
    /** 내용 고치기·새 버전·버전 기록 */
    edit: item.kind === "file" && (change || (space.canWrite && Boolean(item.coEdit))),
    restore: space.canManage || by(item.trashedBy),
    purge: space.canManage,
  };
};

/**
 * 살아 있는 항목 하나. 위 폴더가 휴지통에 있으면 그 항목도 없는 것으로 본다.
 * @returns {Promise<{ item: Object, space: DriveSpace, path: { id: string, name: string }[], rights: Object }>} path는 맨 위부터 바로 위 폴더까지
 */
export const openItem = async (ctx, id) => {
  if (!isId(id)) throw notFound();
  const item = await DriveItem(ctx.academyId).findOne({ _id: id, live: true }).lean();
  if (!item) throw notFound();
  const space = await openSpace(ctx, spaceRefOf(item, ctx.user));
  const path = await pathOf(ctx.academyId, item);
  if (!path) throw notFound();
  return { item, space, path, rights: rightsOn(space, item, ctx.user) };
};

/** 휴지통에 있는 항목 하나. 복원할 수 있는 사람에게만 있다. */
export const openTrashed = async (ctx, id) => {
  if (!isId(id)) throw notFound();
  const item = await DriveItem(ctx.academyId).findOne({ _id: id, live: false, trashedAt: { $ne: null }, purging: { $ne: true } }).lean();
  if (!item) throw notFound();
  const space = await openSpace(ctx, spaceRefOf(item, ctx.user));
  const rights = rightsOn(space, item, ctx.user);
  if (!rights.restore) throw notFound();
  return { item, space, rights };
};

/**
 * 무엇을 넣을 폴더. parentId가 비면 그 자리의 맨 위다.
 * @returns {Promise<{ id: ObjectId|null, path: { id: string, name: string }[] }>} path는 이 폴더까지
 */
export const openFolder = async (ctx, space, parentId) => {
  if (!parentId) return { id: null, path: [] };
  const { item, space: own, path } = await openItem(ctx, parentId);
  if (item.kind !== "folder" || own.type !== space.type || own.id !== space.id) throw notFound();
  return { id: item._id, path: [...path, { id: idText(item), name: item.name }] };
};
