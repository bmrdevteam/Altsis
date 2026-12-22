/**
 * 자료 모아보기(#2386): 보드와 채팅에서 오간 파일과 내가 낸 응답을 한 목록으로 읽는다.
 * 보드 「자료」 탭과 채팅 「내 파일」이 같은 목록을 범위만 바꿔 쓴다.
 *
 * 구조: 범위(services/materialScope.js) → 출처별 조회(services/materialSources.js) → 쪽 합치기(services/materialPage.js).
 * 파일 링크와 삭제는 자료 id로 받아 그때 권한을 다시 본다. 파일 키를 목록에 싣지 않는다.
 */
import mongoose from "mongoose";
import { ChatFile, ChatMessage, ChatRoom } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { boardAccess } from "./boardAccess.js";
import { findLiveBoard } from "./liveFormBoard.js";
import { loadReadablePost } from "./livePostBoard.js";
import { mergeMaterialPage, pageLimit } from "./materialPage.js";
import { boardChatOn, resolveMaterialScope } from "./materialScope.js";
import { MATERIAL_FILE_TYPES, fileTypePattern } from "./materialFileTypes.js";
import {
  loadChatFiles,
  loadMyFormResponses,
  loadMySurveyResponses,
  loadPostFiles,
} from "./materialSources.js";
import { isRoomParticipant } from "../utils/boardChatPermissions.js";

/** 종류: 전체, 내 응답, 파일 전부, 또는 파일 유형 하나(services/materialFileTypes.js). */
export const MATERIAL_KINDS = Object.freeze(["all", "response", "file", ...MATERIAL_FILE_TYPES]);
const MAX_QUERY_LENGTH = 100;
/** 한 쪽을 채우려고 이어 읽는 횟수의 상한. 넘으면 모은 만큼만 돌려주고 다음 쪽으로 넘긴다. */
const MAX_READS_PER_PAGE = 5;

const fail = (status, message) => ({ error: { status, message } });
const isId = (value) => mongoose.Types.ObjectId.isValid(String(value || ""));
const idText = (value) => String(value?._id ?? value ?? "");

/** 검색어를 글자 그대로 찾는 정규식(입력을 정규식으로 해석하지 않는다). 비었으면 null. */
export const searchPattern = (q) => {
  const text = typeof q === "string" ? q.trim().slice(0, MAX_QUERY_LENGTH) : "";
  return text ? new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") : null;
};

/** before 값(ISO 날짜). 없으면 null, 날짜가 아니면 undefined. */
const parseBefore = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/**
 * 자료 목록 한 쪽.
 * @param {{ academyId: string, user: Object, features: { board: boolean, chat: boolean }, query: { scope?: string, kind?: string, board?: string, room?: string, school?: string, season?: string, q?: string, before?: string, limit?: string } }} args
 * @returns {Promise<{ items?: Object[], nextBefore?: string|null, error?: { status: number, message: string } }>}
 */
export const listMaterials = async ({ academyId, user, features, query }) => {
  const kind = query.kind || "all";
  if (!MATERIAL_KINDS.includes(kind)) return fail(400, FIELD_INVALID("kind"));
  const before = parseBefore(query.before);
  if (before === undefined) return fail(400, FIELD_INVALID("before"));

  const scope = await resolveMaterialScope({
    academyId,
    user,
    features,
    scope: query.scope,
    boardId: query.board,
    roomId: query.room,
    schoolId: query.school,
    seasonId: query.season,
  });
  if (scope.error) return scope;

  const limit = pageLimit(query.limit);
  const common = { academyId, user, before, pattern: searchPattern(query.q), limit };
  // 파일 유형을 고르면 파일만, 그 유형만 읽는다.
  const typePattern = fileTypePattern(kind);
  const wantsFiles = kind === "all" || kind === "file" || Boolean(typePattern);
  const wantsResponses = kind === "all" || kind === "response";
  const boardsById = new Map([
    ...scope.boards.map(({ board }) => [idText(board), board]),
    ...(scope.roomBoards || []).map((board) => [idText(board), board]),
  ]);

  /** before보다 오래된 자료 한 묶음(출처마다 원본 limit개까지). */
  const readOnce = async (from) => {
    const args = { ...common, before: from };
    const results = await Promise.all([
      wantsFiles ? loadChatFiles({ ...args, typePattern, rooms: scope.rooms, boardsById }) : null,
      wantsFiles ? loadPostFiles({ ...args, typePattern, boards: scope.boards }) : null,
      wantsResponses ? loadMyFormResponses({ ...args, boards: scope.boards }) : null,
      wantsResponses ? loadMySurveyResponses({ ...args, boards: scope.boards }) : null,
    ]);
    return mergeMaterialPage(results.filter(Boolean), limit);
  };

  // 권한·검색으로 걸러진 뒤 한 묶음이 쪽보다 적을 수 있다. 그대로 돌려주면 몇 건 아래에 「더 보기」가 뜨고,
  // 눌러도 아무것도 붙지 않는 일이 생긴다. 쪽이 차거나 끝에 닿을 때까지 이어 읽는다(상한 MAX_READS_PER_PAGE).
  const items = [];
  let nextBefore = before ? before.toISOString() : null;
  for (let read = 0; read < MAX_READS_PER_PAGE; read += 1) {
    const page = await readOnce(nextBefore ? new Date(nextBefore) : null);
    items.push(...page.items);
    nextBefore = page.nextBefore;
    if (!nextBefore || items.length >= limit) break;
  }
  return { items, nextBefore };
};

/** 채팅 파일 하나와 그 방. 지운 파일은 없는 것으로 본다. */
const loadChatFile = async (academyId, fileId) => {
  if (!isId(fileId)) return fail(400, FIELD_INVALID("id"));
  const file = await ChatFile(academyId).findById(fileId);
  if (!file || file.isDeleted) return fail(404, __NOT_FOUND("file"));
  return { file };
};

/** 채팅 파일을 받을 수 있는지: 올린 사람이거나, 그 방 참여자(보드 채팅방이면 보드도 읽을 수 있어야 한다)이고 메시지가 남아 있을 때. */
const canReadChatFile = async (academyId, file, user, features) => {
  if (idText(file.user) === idText(user._id)) return true;
  const room = await ChatRoom(academyId).findById(file.room).lean();
  if (!room || room.isActive === false || !isRoomParticipant(room, user._id)) return false;
  if (!(room.board ? features.board : features.chat)) return false;
  if (room.board) {
    const board = await findLiveBoard(academyId, room.board);
    if (!board || !boardChatOn(board)) return false;
    if (!(await boardAccess(academyId, board, user)).canRead) return false;
  }
  if (!file.message) return false;
  const message = await ChatMessage(academyId).findById(file.message).select("isDeleted").lean();
  return Boolean(message) && !message.isDeleted;
};

/**
 * 자료 id로 내려받을 파일을 찾는다. 권한을 여기서 다시 본다.
 * @param {{ academyId: string, user: Object, features: { board: boolean, chat: boolean }, id: string }} args id는 목록의 `chat:<파일>` 또는 `post:<글>:<첨부 순번>`
 * @returns {Promise<{ key?: string, fileName?: string, error?: { status: number, message: string } }>}
 */
export const resolveMaterialFile = async ({ academyId, user, features, id }) => {
  const [type, first, second, ...rest] = String(id || "").split(":");
  if (type === "chat" && second === undefined) {
    const { file, error } = await loadChatFile(academyId, first);
    if (error) return { error };
    if (!(await canReadChatFile(academyId, file, user, features))) return fail(403, PERMISSION_DENIED);
    return { key: file.key, fileName: file.fileName };
  }
  if (type === "post" && rest.length === 0 && /^\d+$/.test(second || "")) {
    if (!isId(first)) return fail(400, FIELD_INVALID("id"));
    if (!features.board) return fail(403, PERMISSION_DENIED);
    const { post, error } = await loadReadablePost(academyId, first, user, { lean: true });
    if (error) return { error };
    const attachment = (post.attachments || [])[Number(second)];
    if (!attachment?.key || (attachment.type ?? "file") !== "file") return fail(404, __NOT_FOUND("file"));
    return { key: attachment.key, fileName: attachment.fileName };
  }
  return fail(400, FIELD_INVALID("id"));
};

/**
 * 자료함에서 파일을 숨긴다. 내가 올린 채팅 파일만(채팅 「내 파일」의 삭제와 같은 소프트 삭제).
 * 응답과 글 첨부는 출처에서만 지운다.
 * @param {{ academyId: string, user: Object, id: string }} args
 * @returns {Promise<{ error?: { status: number, message: string } }>}
 */
export const hideMaterialFile = async ({ academyId, user, id }) => {
  const [type, fileId, extra] = String(id || "").split(":");
  if (type !== "chat" || extra !== undefined) return fail(400, FIELD_INVALID("id"));
  const { file, error } = await loadChatFile(academyId, fileId);
  if (error) return { error };
  if (idText(file.user) !== idText(user._id)) return fail(403, PERMISSION_DENIED);
  file.isDeleted = true;
  await file.save();
  return {};
};
