/**
 * 보드를 옮겨 만드는 한 길(#2822). 보드 복제·보드 템플릿 적용·보드 파일 올리기, 그리고 문서 템플릿 적용이 모두 여기로 온다.
 * 설정·활동·문서를 옮겨 적는 일은 변환기(services/templateConverter의 board.js · boardActivity.js · boardPost.js)가 하고,
 * 이 파일은 원본을 읽어 권한을 보고, 받은 값으로 보드와 활동·문서를 만든다.
 */
import mongoose from "mongoose";
import { AltForm, AltSheet, Board, Post } from "../models/index.js";
import { FIELD_INVALID, PERMISSION_DENIED, __NOT_FOUND } from "../messages/index.js";
import { BOARD, BOARD_POST } from "../constants/templates.js";
import { isSchoolManager } from "../utils/schoolManager.js";
import { canManageBoard, getUserRoleInSeason } from "./boards.js";
import { findLiveBoard } from "./liveFormBoard.js";
import { receiveBoardActivity, refusalOfConverterError } from "./boardActivityTransfer.js";
import { exportForTransfer, importFromTransfer } from "./templateConverter/index.js";

const refusal = (status, message) => ({ error: { status, body: { message } } });
const isId = (value) => typeof value === "string" && mongoose.isValidObjectId(value);
const isIdList = (value) => Array.isArray(value) && value.every(isId);
const memberOf = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

/** 커버 색을 정하지 않은 보드의 색(이름으로 고른다). */
const PRESET_COLORS = Object.freeze(["#6366f1", "#8b5cf6", "#ec4899", "#14b8a6", "#f59e0b", "#3b82f6", "#10b981", "#ef4444", "#78716c", "#0ea5e9"]);
export const presetBoardColor = (name) => {
  let hash = 5381;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 33) ^ name.charCodeAt(i);
  return PRESET_COLORS[Math.abs(hash) % PRESET_COLORS.length];
};

/**
 * 이 학교에 보드를 만들 수 있는 사람: 학교 관리자, 또는 학교가 보드 만들기를 허락한 역할(교사·학생).
 * 보드 만들기·보드 템플릿 적용·보드 파일 올리기가 같은 규칙을 쓴다.
 * @param {string} academyId
 * @param {object} user
 * @param {{ _id: unknown, schoolId: string, boardCreationPermission?: object }} school
 * @param {unknown} [seasonId] 화면이 보고 있는 학기(요청에서 온 값). 학기마다 역할이 다를 수 있어 그 학기의 활성 등록으로 본다.
 *   id 글자가 아니면 거절한다. 없으면 지금 학기의 역할로 본다
 * @returns {Promise<{ allowed: boolean, isManager: boolean }>}
 */
export const boardCreationAccess = async (academyId, user, school, seasonId) => {
  if (isSchoolManager(user, school._id)) return { allowed: true, isManager: true };
  if (seasonId && !isId(seasonId)) return { allowed: false, isManager: false };
  const role = await getUserRoleInSeason(academyId, school.schoolId, user, seasonId);
  const permission = school.boardCreationPermission || { teacher: false, student: false };
  // 참으로 저장된 것만: 저장된 문서에는 parent라는 함수가 있어 학부모가 늘 참으로 읽혔다
  return { allowed: !!role && permission[role] === true, isManager: false };
};

/** 이름에서 주소 조각(slug)을 만든다. 그 학교에 같은 것이 있으면 숫자를 붙인다. */
export const freeBoardSlug = async (academyId, schoolId, name) => {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9가-힣]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || `board-${Date.now()}`;
  let slug = base;
  for (let suffix = 2; await Board(academyId).exists({ school: schoolId, slug }); suffix += 1) slug = `${base}-${suffix}`;
  return slug;
};

/** 그 학교의 살아 있는 보드와 이름이 겹치면 「이름 (2)」처럼 붙인다(템플릿 적용·파일 올리기). */
export const freeBoardName = async (academyId, schoolId, name) => {
  const taken = new Set((await Board(academyId).find({ school: schoolId, isActive: true }).select("name").lean()).map((board) => board.name));
  let free = name;
  for (let suffix = 2; taken.has(free); suffix += 1) free = `${name} (${suffix})`;
  return free;
};

/**
 * 변환기가 준 설정으로 보드를 만든다. 만든 사람이 관리자로 들어가고, 멤버·작성 권한에는 역할 묶음과 만든 사람만 든다.
 * @param {object} input
 * @param {string} input.academyId
 * @param {object} input.user req.user
 * @param {{ _id: unknown, schoolId: string, schoolName: string }} input.school
 * @param {object} input.values importBoard의 결과 가운데 board
 * @param {string} input.name 보드 이름(부르는 쪽이 정한다)
 * @param {"official"|"user"} input.boardType 보드 종류(부르는 쪽이 만드는 사람의 권한으로 정한다)
 * @returns {Promise<object>} Board 문서
 */
export const createBoardFromValues = async ({ academyId, user, school, values, name, boardType }) => {
  const { members, writers, ...settings } = values;
  return Board(academyId).create({
    ...settings,
    school: school._id,
    schoolId: school.schoolId,
    schoolName: school.schoolName,
    name,
    slug: await freeBoardSlug(academyId, school._id, name),
    creator: user._id,
    creatorId: user.userId,
    creatorName: user.userName,
    boardType,
    altBoardRole: new Map([[String(user._id), "admin"]]),
    coverColor: settings.coverColor || presetBoardColor(name),
    members: { groups: members.groups, users: [memberOf(user)] },
    writers: { groups: writers.groups, users: [memberOf(user)] },
  });
};

/**
 * 변환기가 준 값으로 문서를 만든다. 작성자는 받는 사람이고 늘 비공개(초안)다 — 글 수와 알림에 들지 않는다.
 * @param {string} academyId
 * @param {object} board Board 문서
 * @param {object} user req.user
 * @param {object} values importBoardPost의 결과
 * @returns {Promise<object>} Post 문서
 */
export const createBoardPost = (academyId, board, user, values) =>
  Post(academyId).create({
    board: board._id,
    author: user._id,
    authorId: user.userId,
    authorName: user.userName,
    authorProfile: user.profile,
    title: values.title,
    content: values.content,
    ...(values.category ? { category: values.category } : {}),
    isActive: true,
    isDraft: true,
    isPinned: values.isPinned,
    permissionRead: values.permissionRead || undefined,
    attachments: values.attachments,
    ...(values.docSource ? { docSource: values.docSource } : {}),
  });

/**
 * 템플릿·파일에 담을 보드와 고른 활동·문서를 읽는다. 보드를 관리할 수 있는 사람만 한다.
 *  - 활동: 고르지 않으면 모두. 웹앱 활동은 본문이 이 형식에 실리지 않아 담지 않는다(골라 넣으면 400).
 *  - 문서: 고르지 않으면 담지 않는다. 고를 수 있는 것은 공개된 문서와 내가 쓴 초안뿐이다(남의 초안은 작성자만 본다).
 * @param {object} user
 * @param {string} boardId
 * @param {{ activities?: string[], posts?: string[] }} [picks]
 * @returns {Promise<{ board?: object, activities?: object[], posts?: object[], error?: { status: number, body: object } }>}
 */
export const loadBoardContent = async (user, boardId, picks = {}) => {
  const { academyId } = user;
  const board = await findLiveBoard(academyId, boardId);
  if (!board) return refusal(404, __NOT_FOUND("board"));
  if (!canManageBoard(board, user)) return refusal(403, PERMISSION_DENIED);
  for (const key of ["activities", "posts"]) {
    if (picks[key] !== undefined && !isIdList(picks[key])) return refusal(400, FIELD_INVALID(key));
  }

  const usable = await AltForm(academyId).find({ board: board._id, isActive: true, kind: { $ne: "app" } }).sort({ createdAt: 1 });
  let activities = usable;
  if (picks.activities) {
    const asked = new Set(picks.activities);
    activities = usable.filter((form) => asked.has(String(form._id)));
    if (activities.length !== asked.size) return refusal(400, FIELD_INVALID("activities"));
  }

  let posts = [];
  if (picks.posts?.length) {
    const asked = [...new Set(picks.posts)];
    posts = await Post(academyId)
      .find({ _id: { $in: asked }, board: board._id, isActive: true, $or: [{ author: user._id }, { isDraft: { $ne: true } }] })
      .sort({ isPinned: -1, createdAt: 1 })
      .lean();
    if (posts.length !== asked.length) return refusal(400, FIELD_INVALID("posts"));
  }
  return { board, activities, posts };
};

/** 보드와 고른 활동·문서를 「템플릿」 쓰임의 본문으로(템플릿 저장·내용 바꾸기·파일 내려받기가 함께 쓴다). */
export const boardPayloadOf = ({ board, activities, posts }) => exportForTransfer(BOARD, { board, activities, posts }, "template");

/** 만들다 만 보드를 치운다: 방금 만든 것이라 다른 자료가 가리키지 않는다. */
const discardBoard = async (academyId, board) => {
  await Promise.all([AltSheet, AltForm, Post].map((model) => model(academyId).deleteMany({ board: board._id })));
  await Board(academyId).deleteOne({ _id: board._id });
};

/**
 * 옮길 모양(템플릿 본문 또는 올린 파일의 본문)으로 새 보드를 만든다. 활동은 비공개로, 문서는 초안으로 들어간다.
 * 쓰기 전에 본문 전체를 변환기로 검사하고, 만들다 실패하면 만든 것을 치운다(반쪽 보드가 남지 않는다).
 * 권한(이 학교에 보드를 만들 수 있는지)은 부르는 쪽이 먼저 본다.
 *
 * @param {object} input
 * @param {object} input.user
 * @param {{ _id: unknown, schoolId: string, schoolName: string }} input.school
 * @param {boolean} input.isManager 학교 관리자인지(공식 보드는 학교 관리자만 만든다)
 * @param {object} input.portable 보드의 옮길 모양
 * @param {string} [input.name] 이름을 따로 줄 때. 겹치면 「이름 (2)」처럼 붙인다
 * @param {string} input.zone 학교 시간대
 * @param {string} [input.seasonId] AI 대화 칸을 쓸 수 있는지 볼 학기
 * @returns {Promise<{ board: object, counts: { activities: number, posts: number } }>}
 * @throws 거절(err.status, err.body)
 */
export const receiveBoard = async ({ user, school, isManager, portable, name, zone, seasonId }) => {
  const { academyId } = user;
  let received;
  try {
    received = importFromTransfer(BOARD, portable, { academyId });
  } catch (err) {
    throw refusalOfConverterError(err) || err;
  }
  const asked = typeof name === "string" ? name.trim() : "";
  const board = await createBoardFromValues({
    academyId,
    user,
    school,
    values: received.board,
    name: await freeBoardName(academyId, school._id, asked || received.board.name),
    boardType: isManager && received.board.boardType === "official" ? "official" : "user",
  });
  try {
    for (const activity of portable.activities || []) {
      await receiveBoardActivity({ academyId, board, user, portable: activity, zone, seasonId, period: {} });
    }
    for (const post of received.posts) await createBoardPost(academyId, board, user, post);
  } catch (err) {
    await discardBoard(academyId, board);
    throw err;
  }
  return { board, counts: { activities: received.activities.length, posts: received.posts.length } };
};

/**
 * 문서의 옮길 모양(문서 템플릿의 본문)으로 이 보드에 초안 문서를 만든다. 권한(보드에 글을 쓸 수 있는지)은 부르는 쪽이 먼저 본다.
 * @param {object} input
 * @param {object} input.user
 * @param {object} input.board
 * @param {object} input.portable
 * @param {string} [input.title] 이름을 따로 줄 때
 * @returns {Promise<object>} Post 문서
 * @throws 거절(err.status, err.body)
 */
export const receiveBoardPost = async ({ user, board, portable, title }) => {
  let values;
  try {
    values = importFromTransfer(BOARD_POST, portable, { academyId: user.academyId });
  } catch (err) {
    throw refusalOfConverterError(err) || err;
  }
  const asked = typeof title === "string" ? title.trim() : "";
  return createBoardPost(user.academyId, board, user, { ...values, title: asked || values.title });
};
