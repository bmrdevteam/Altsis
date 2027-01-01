/**
 * 보드 변환기(#2822). 보드 복제·보드 템플릿·보드 파일이 보드를 옮겨 적는 한 곳이다.
 * 꾸러미(pack.js)가 여러 양식을 담듯, 보드는 활동 여러 개와 문서 여러 개를 담는다.
 * 낱개를 옮겨 적는 일은 종류마다의 변환기(boardActivity.js, boardPost.js)가 하고, 이 파일은 보드 설정을 옮기고 묶고 풀 뿐이다.
 *
 *   보드 + 고른 활동들 + 고른 문서들 ──exportBoard(쓰임)──▶ 옮길 모양 ──importBoard──▶ 새 보드에 넣을 값
 *
 * 옮길 모양:
 *   { name, description, boardType, boardMode, contentViewMode, coverColor?, chatIcon?, chatEnabled, notificationEvents,
 *     members: { groups }, writers: { groups }, activities: 보드 활동[], posts: 보드 문서[] }
 *
 * | 항목 | 복제(clone) | 템플릿·파일(template) |
 * | :--- | :--- | :--- |
 * | 이름, 설명, 보드 종류·모드·보기 방식, 커버 색, 채팅 아이콘, 채팅 사용 여부, 알림 설정 | 그대로 | 그대로 |
 * | 멤버·작성 권한의 역할 묶음(관리자·교사·학생·학부모) | 그대로 | 그대로 |
 * | 멤버·작성 권한의 사람, 옛 권한 칸의 예외, 만든 사람, 보드 안 역할 | 빼기(받는 사람이 관리자로 들어간다) | 빼기 |
 * | 학기 연결(scope·season) | 그대로 | 빼기(학교 보드가 된다) |
 * | 커버 그림 | 그대로 | 빼기 |
 * | 수업 연결, 응답, 댓글, 채팅, 읽음 기록, 즐겨찾기, 글 수 | 빼기 | 빼기 |
 * | 활동, 문서 | 낱개 변환기의 「복제」 | 낱개 변환기의 「템플릿」 |
 *
 * DB를 읽거나 쓰지 않는다.
 */
import { converterError, exportBoardActivity, importBoardActivity } from "./boardActivity.js";
import { exportBoardPost, importBoardPost } from "./boardPost.js";
import { BOARD_CHAT_ICONS } from "../boardChatIcon.js";

const CARRIES = Object.freeze({
  clone: { link: true, coverImage: true },
  template: { link: false, coverImage: false },
});
export const BOARD_PURPOSES = Object.freeze(Object.keys(CARRIES));

/** 보드 하나에 담는 수와 글 길이의 상한. */
export const BOARD_LIMITS = Object.freeze({ activities: 100, posts: 200, name: 120, description: 2000, coverColor: 64 });

/** 모델(models/Board.js)의 허용값과 같다(어긋나면 tests/services/boardTemplateDb.test.js가 떨어진다). */
export const BOARD_MODES = Object.freeze(["classic", "alt"]);
export const BOARD_TYPES = Object.freeze(["official", "user"]);
export const BOARD_VIEW_MODES = Object.freeze(["table", "blog"]);
export const BOARD_ROLE_GROUPS = Object.freeze(["manager", "teacher", "student", "parent"]);
export const BOARD_NOTIFICATION_EVENTS = Object.freeze(["newPost", "boardInvitation", "altFormApprovalRequest", "altFormApprovalResult", "formDeadlineCalendar"]);
const LINK_KEYS = Object.freeze(["season", "seasonYear", "seasonTerm"]);

const isRecord = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const plainOf = (value) => JSON.parse(JSON.stringify(value ?? null));
const flagsOf = (keys, source) => Object.fromEntries(keys.map((key) => [key, source?.[key] === true]));
const listOf = (value, max) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max) throw converterError("INVALID_BOARD");
  return value;
};
const pick = (allowed, value, fallback) => (allowed.includes(value) ? value : fallback);

/**
 * 보드와 고른 활동·문서를 옮길 모양으로.
 * @param {object} source
 * @param {object} source.board Board 문서 또는 lean 객체
 * @param {object[]} [source.activities] 담을 AltForm들
 * @param {object[]} [source.posts] 담을 Post들
 * @param {"clone"|"template"} purpose
 * @returns {object} 옮길 모양(JSON으로 그대로 적을 수 있다)
 * @throws 변환기 오류(UNKNOWN_PURPOSE | INVALID_BOARD | INVALID_POST)
 */
export const exportBoard = (source, purpose) => {
  const carries = CARRIES[purpose];
  if (!carries) throw converterError("UNKNOWN_PURPOSE");
  const board = plainOf(source?.board);
  if (!isRecord(board)) throw converterError("INVALID_BOARD");
  const exported = {
    name: typeof board.name === "string" ? board.name : "",
    description: typeof board.description === "string" ? board.description : "",
    boardType: pick(BOARD_TYPES, board.boardType, "official"),
    boardMode: pick(BOARD_MODES, board.boardMode, "alt"),
    contentViewMode: pick(BOARD_VIEW_MODES, board.contentViewMode, "table"),
    // 채팅 칸이 없는 옛 보드는 켠 것으로 본다(복제가 그렇게 옮겼다).
    chatEnabled: board.chatEnabled !== false,
    members: { groups: flagsOf(BOARD_ROLE_GROUPS, board.members?.groups) },
    writers: { groups: flagsOf(BOARD_ROLE_GROUPS, board.writers?.groups) },
  };
  if (typeof board.coverColor === "string" && board.coverColor) exported.coverColor = board.coverColor;
  if (typeof board.chatIcon === "string" && board.chatIcon) exported.chatIcon = board.chatIcon;
  if (isRecord(board.notificationEvents)) exported.notificationEvents = flagsOf(BOARD_NOTIFICATION_EVENTS, board.notificationEvents);
  // 이름이 드러나는 설정이라 같은 학원 안의 복제만 잇는다. 템플릿·파일로 만든 보드는 꺼진 채 시작한다.
  if (carries.link && board.parentsSeeMembers === true) exported.parentsSeeMembers = true;
  if (carries.coverImage && typeof board.coverImage === "string" && board.coverImage) exported.coverImage = board.coverImage;
  if (carries.link && board.scope === "season") {
    exported.scope = "season";
    for (const key of LINK_KEYS) if (board[key] != null) exported[key] = board[key];
  }
  exported.activities = listOf(source.activities, BOARD_LIMITS.activities).map((activity) => exportBoardActivity(activity, purpose));
  exported.posts = listOf(source.posts, BOARD_LIMITS.posts).map((post) => exportBoardPost(post, purpose));
  return exported;
};

/**
 * 옮길 모양을 새 보드에 넣을 값으로. 하나라도 틀리면 아무것도 돌려주지 않는다(만드는 쪽은 쓰기 전에 전체를 검사한다).
 * 모르는 키는 버린다. 파일에 적힌 학기 연결·커버 그림·채팅 아이콘(목록 밖)은 받지 않는다. 복제(trusted)는 같은 학원이라 그대로 받는다.
 *
 * @param {object} portable
 * @param {{ academyId?: string, trusted?: boolean }} [options]
 * @returns {{ board: object, activities: object[], posts: object[] }} board: Board에 넣을 설정(학교·만든 사람·멤버의 사람은 만드는 쪽이 넣는다),
 *   activities: importBoardActivity의 결과들, posts: importBoardPost의 결과들
 * @throws 변환기 오류(INVALID_BOARD | INVALID_POST | INVALID_FILE | UNSUPPORTED_KIND | INVALID_ATTACHMENT_KEY)
 */
export const importBoard = (portable, options = {}) => {
  if (!isRecord(portable)) throw converterError("INVALID_BOARD");
  const trusted = options.trusted === true;
  const name = typeof portable.name === "string" ? portable.name.trim() : "";
  if (!name || (!trusted && name.length > BOARD_LIMITS.name)) throw converterError("INVALID_BOARD");
  if (portable.description !== undefined && typeof portable.description !== "string") throw converterError("INVALID_BOARD");
  for (const [key, allowed] of [["boardType", BOARD_TYPES], ["boardMode", BOARD_MODES], ["contentViewMode", BOARD_VIEW_MODES]]) {
    if (portable[key] !== undefined && !allowed.includes(portable[key])) throw converterError("INVALID_BOARD");
  }
  if (portable.coverColor !== undefined && (typeof portable.coverColor !== "string" || portable.coverColor.length > BOARD_LIMITS.coverColor)) throw converterError("INVALID_BOARD");

  const board = {
    name,
    description: (portable.description || "").slice(0, trusted ? undefined : BOARD_LIMITS.description),
    boardType: portable.boardType || "official",
    boardMode: portable.boardMode || "alt",
    contentViewMode: portable.contentViewMode || "table",
    chatEnabled: portable.chatEnabled !== false,
    members: { groups: flagsOf(BOARD_ROLE_GROUPS, portable.members?.groups) },
    writers: { groups: flagsOf(BOARD_ROLE_GROUPS, portable.writers?.groups) },
  };
  if (portable.coverColor) board.coverColor = portable.coverColor;
  if (typeof portable.chatIcon === "string" && (trusted || BOARD_CHAT_ICONS.includes(portable.chatIcon))) board.chatIcon = portable.chatIcon;
  if (isRecord(portable.notificationEvents)) board.notificationEvents = flagsOf(BOARD_NOTIFICATION_EVENTS, portable.notificationEvents);
  if (trusted && portable.parentsSeeMembers === true) board.parentsSeeMembers = true;
  if (trusted && typeof portable.coverImage === "string") board.coverImage = portable.coverImage;
  if (trusted && portable.scope === "season") {
    board.scope = "season";
    for (const key of LINK_KEYS) if (portable[key] != null) board[key] = portable[key];
  } else board.scope = "school";

  return {
    board,
    activities: listOf(portable.activities, BOARD_LIMITS.activities).map((activity) => importBoardActivity(activity, options)),
    posts: listOf(portable.posts, BOARD_LIMITS.posts).map((post) => importBoardPost(post, options)),
  };
};
