/**
 * Alter 학사 검색의 보드·글 표. 보드는 보드 목록 화면과 같은 보드(services/boardList.js)만 받고,
 * 글은 그 보드의 글 중 열람 대상(비공개 초안·읽기 대상 지정)을 화면과 같이 거른다(#1189).
 */

import { Post } from "../models/index.js";
import { canUserSeePost } from "./boards.js";
import { withPostVisibilityFields } from "./postVisibilityFields.js";
import { mergeQueryAnd } from "./alterSearchPushdown.js";
import { SEARCH_TABLE_ROW_CAP, searchTimeText } from "./alterSearchSql.js";

const CLIP = 400;
const idStr = (v) => (v == null ? "" : String(v));
const clip = (v, max = CLIP) => {
  const s = v == null ? "" : String(v);
  return s.length <= max ? s : `${s.slice(0, max)}…`;
};
const capRows = (rows) => (Array.isArray(rows) ? rows.slice(0, SEARCH_TABLE_ROW_CAP) : []);

export const loadBoards = async ({ boards, mongoFilter }) => {
  let list = boards;
  if (mongoFilter?.name != null) {
    const names = mongoFilter.name.$in || [mongoFilter.name];
    list = boards.filter((b) => names.includes(b.name));
  }
  return capRows(list).map((b) => ({
    id: idStr(b._id),
    name: b.name || "",
    description: clip(b.description || "", 200),
    scope: b.scope || "",
    is_default: b.isDefault ? 1 : 0,
    post_count: b.postCount ?? 0,
  }));
};

/**
 * @param {Object} args
 * @param {(board: Object) => Promise<{ role: string|null }>} args.judge 보드 판정(services/boardAccess.js). 글 열람 대상은
 *   보드의 학기 역할로 본다(지난 학기 보드의 「학생」 대상 글을 지금 역할로 보지 않는다).
 */
export const loadPosts = async ({ academyId, boards, user, judge, mongoFilter, zone }) => {
  if (!boards.length) return [];
  const posts = await Post(academyId)
    .find(
      mergeQueryAnd(
        {
          board: { $in: boards.map((b) => b._id) },
          isActive: { $ne: false },
        },
        mongoFilter
      )
    )
    .select(withPostVisibilityFields("title authorName content createdAt isPinned postType"))
    .sort({ createdAt: -1 })
    .limit(SEARCH_TABLE_ROW_CAP)
    .lean();
  const boardName = new Map(boards.map((b) => [idStr(b._id), b.name || ""]));
  // 글 열람 대상(비공개 초안·읽기 대상 지정)은 보드 화면과 같이 거른다.
  const roleByBoard = new Map();
  for (const board of boards) roleByBoard.set(idStr(board._id), (await judge(board))?.role ?? null);
  const seen = posts.filter((p) => canUserSeePost(p, user, roleByBoard.get(idStr(p.board)) ?? null));
  return capRows(seen).map((p) => ({
    id: idStr(p._id),
    board_id: idStr(p.board),
    board_name: boardName.get(idStr(p.board)) || "",
    title: p.title || "",
    author_name: p.authorName || "",
    content: clip(p.content || "", CLIP),
    created_at: searchTimeText(p.createdAt, zone),
    is_pinned: p.isPinned ? 1 : 0,
    post_type: p.postType || "general",
  }));
};
