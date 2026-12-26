/**
 * 활동을 만들 곳 고르기. 화면의 「활동 만들기」 버튼이 보이는 보드(canManageForm)와,
 * 이번 학기 내가 가르치는 수업 중 아직 수업 보드가 없는 수업이 후보다.
 *
 * 교사가 "2학년 과학 보드에"라고 하면 대개 그 수업의 수업 보드를 뜻한다. 수업 보드는 수업 화면에서
 * 교사가 처음 만들 때 생기므로, 없으면 "권한이 없다"가 아니라 그 수업 보드를 같이 만들자고 해야 한다
 * (2026-12-12 햇살중 측정: 보드가 하나도 없는 학교에서 "권한이 없어 만들지 못했다"고 답함).
 * 보드 범위는 보드 목록과 같다: 이 학교의 활성 보드 중 학교 범위이거나 이번 학기 범위인 것,
 * 수업 보드는 그 수업의 학기가 이번 학기인 것만.
 */

import { boardOnCard } from "../../core/openCard.js";
import { Board, Enrollment, Syllabus } from "../../../models/index.js";
import { canManageForm } from "../../../services/altForms.js";
import { listBoardsOnScreen } from "../../../services/boardList.js";
import { particle, quoteWith } from "../../core/particle.js";
import { teachesCourse } from "./courseRole.js";
import { justMadeBoard, saysJustMade } from "./recentBoard.js";
import { missingSaidBoard, saidBoardPhrase } from "./saidBoard.js";
import { ungroundedChoice } from "./targets.js";
export { missingBoardAsk } from "./saidBoard.js";
import { pointsAtOpenBoard } from "../../routing/rules/pointsAtOpen.js";
import { titlePattern } from "./settingsCatalog.js";
import { count, withMustSay } from "../../core/counts.js";

const ID_RE = /^[a-f0-9]{24}$/i;
/** 아직 보드가 없는 수업 후보의 id 꼴. 누를 때 이 수업의 수업 보드를 먼저 만든다. */
export const COURSE_TARGET_PREFIX = "course:";

export const boardLabel = (board) => String(board?.name || board?.title || "보드");

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();

/**
 * 이 학교에서 사용자가 다룰 수 있는 보드 전체. 기본은 활동을 만들 수 있는 보드(canManageForm)이고,
 * 보드 자체(이름·구성원)를 고치는 일은 화면과 같이 canManageBoard로 거른다.
 */
export const loadManageableBoards = async (ctx, { check = canManageForm } = {}) => {
  const schoolId = ctx.school?._id || ctx.schoolId;
  if (!schoolId || !ctx.academyId || !ctx.user) return [];
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const boards = await Board(ctx.academyId).find({
    school: schoolId,
    isActive: true,
    boardMode: "alt",
    $or: [
      { scope: "school" },
      { scope: { $exists: false } },
      { scope: null },
      ...(ID_RE.test(seasonId) ? [{ scope: "season", season: seasonId }] : []),
    ],
  });
  // 수업 보드는 학교 범위로 저장되지만 목록은 그 수업의 학기에서만 보인다(지난 학기 같은 이름 수업 보드 제외).
  const usable = boards.filter(
    (board) =>
      check(board, ctx.user) &&
      (!board.syllabus || !seasonId || String(board.season || "") === seasonId)
  );
  return orderLikeScreen(ctx, usable, check);
};

/** 보드 목록 화면에 없는 보드(관리자가 주소로만 여는 보드). 고르라고 내미는 후보에서는 뺀다(#1189). */
const OFF_LIST = new WeakSet();
export const isOffList = (board) => Boolean(board && typeof board === "object" && OFF_LIST.has(board));

/**
 * 지금 연 보드를 맨 앞에, 다음은 보드 목록 화면에 보이는 보드, 그 뒤에 목록에 없는 보드.
 * 2026-12-15 #1189: 관리자 계정의 보드 고르기 카드가 화면 목록에 없는 보드 6곳을 내밀고, 지금 연 새 보드는 빠졌다.
 * 연 보드가 학기·범위 조건에 걸려 위 조회에 없더라도 사용자가 화면에서 연 보드이므로 넣는다(#1185 연 글을 못 찾음).
 */
const orderLikeScreen = async (ctx, boards, check) => {
  const openId = String(ctx.pageContext?.boardId || "");
  let open = boards.find((board) => String(board._id) === openId) || null;
  if (!open && ID_RE.test(openId)) {
    const row = await Board(ctx.academyId).findOne({ _id: openId, school: ctx.school?._id || ctx.schoolId, isActive: true });
    if (row && check(row, ctx.user)) open = row;
  }
  const school = ctx.school?._id ? ctx.school : null;
  const seasonId = String(ctx.seasonId || ctx.season?._id || "");
  const listed = school
    ? new Set(
        (await listBoardsOnScreen({ academyId: ctx.academyId, school, user: ctx.user, seasonId: ID_RE.test(seasonId) ? seasonId : null, lean: true })).map(
          (board) => String(board._id)
        )
      )
    : null;
  const rest = boards.filter((board) => board !== open);
  const on = listed ? rest.filter((board) => listed.has(String(board._id))) : rest;
  const off = listed ? rest.filter((board) => !listed.has(String(board._id))) : [];
  off.forEach((board) => OFF_LIST.add(board));
  return [...(open ? [open] : []), ...on, ...off];
};

/** 고르라고 내밀 후보: 화면 목록에 있는 보드(없으면 전체) 앞 6곳. 이름으로 짚으면 목록 밖 보드도 고를 수 있다. */
const shortlist = (list) => {
  const shown = list.filter((board) => !isOffList(board));
  return (shown.length ? shown : list).slice(0, 6);
};

/**
 * 말에 맞는 보드가 여럿인데 모두 목록 화면에 없는 보드면, 그 이름들을 내밀지 않고 말한 보드가 없는 것으로 본다(said).
 * 「시험 보드에 퀴즈 만들어 줘」에 이름에 「시험」이 든 숨은 보드 6곳이 보기로 나오고 화면의 보드는 빠졌다(#2941).
 */
const fitting = (fits, boards, phrase) =>
  fits.some((board) => !isOffList(board)) || boards.every(isOffList)
    ? { candidates: shortlist(fits) }
    : { candidates: shortlist(boards), missed: true, said: phrase };

/** 이번 학기 내가 가르치는 수업 중 활성 수업 보드가 없는 것. 수업 화면의 「보드 만들기」와 같은 대상. */
export const loadBoardlessCourses = async (ctx, boards = []) => {
  const userId = ctx.user?._id;
  const seasonId = ctx.seasonId || ctx.season?._id;
  if (!ctx.academyId || !userId || !seasonId) return [];
  const rows = await Syllabus(ctx.academyId)
    .find({ season: seasonId, $or: [{ user: userId }, { "teachers._id": userId }] })
    .select("classTitle user teachers altBoard")
    .limit(40)
    .lean();
  const mine = (rows || []).filter((row) => teachesCourse(row, userId));
  const linked = new Set(boards.map((board) => String(board.syllabus || "")).filter(Boolean));
  const open = mine.filter((row) => !linked.has(String(row._id)));
  if (!open.length) return [];
  // 보드 id가 남아 있어도 지워졌거나 닫힌 보드면 수업 화면처럼 새로 만든다.
  const boardIds = open.map((row) => row.altBoard).filter(Boolean);
  const alive = boardIds.length
    ? new Set(
        (await Board(ctx.academyId).find({ _id: { $in: boardIds }, isActive: true }).select("_id").lean()).map(
          (row) => String(row._id)
        )
      )
    : new Set();
  const boardless = open.filter((row) => !row.altBoard || !alive.has(String(row.altBoard)));
  return Promise.all(
    boardless.map(async (row) => ({
      _id: `${COURSE_TARGET_PREFIX}${row._id}`,
      name: row.classTitle,
      course: String(row._id),
      students: await Enrollment(ctx.academyId).countDocuments({ syllabus: row._id }),
    }))
  );
};

/** 활동을 만들 수 있는 곳: 보드, 그리고 보드가 아직 없는 내 수업. */
export const loadActivityTargets = async (ctx) => {
  const boards = await loadManageableBoards(ctx);
  return [...boards, ...(await loadBoardlessCourses(ctx, boards))];
};

/**
 * 말한 보드 이름으로 고른다. 이름이 없으면 사용자가 "○○ 수업 보드"라고 한 그 수업 보드, 아니면 지금 연 보드,
 * 그것도 없고 만들 수 있는 보드가 하나뿐이면 그 보드.
 * @returns {{ board?: object, candidates?: object[], error?: string }}
 */
/**
 * 이름 없이 "수업 보드에"라고 한 말에서 그 수업의 보드를 찾는다. 말에 이름이 든 수업 보드(또는 보드 없는 수업)가
 * 하나일 때만 고른다. "이 보드·여기"라고 했으면 지금 연 보드를 뜻하므로 고르지 않는다.
 * 2026-12-12 햇살중 실측: 「2학년 과학 기말고사 대비」 보드를 연 채 "다음 2학년 과학 수업 지도안 써서 수업 보드에 올려 줘"에
 * 확인 카드가 연 보드에 올리겠다고 함(초안 줄은 「2학년 과학」 수업 보드를 고름).
 */
export const courseBoardNamedIn = (boards, message) => {
  const text = String(message || "");
  if (!/수업\s*보드/.test(text) || /(이|이번|지금|현재)\s*보드|여기에?\s/.test(text)) return null;
  const said = squash(text);
  const named = (Array.isArray(boards) ? boards : []).filter((board) => {
    const isCourse = Boolean(board?.syllabus) || String(board?._id || "").startsWith(COURSE_TARGET_PREFIX);
    const label = squash(boardLabel(board));
    return isCourse && label.length >= 2 && said.includes(label);
  });
  // 「2학년 과학」과 「2학년 과학 심화」가 모두 들어 있으면 긴 이름만 남긴다.
  const longest = named.filter(
    (board) => !named.some((other) => other !== board && squash(boardLabel(other)).includes(squash(boardLabel(board))))
  );
  return longest.length === 1 ? longest[0] : null;
};

/**
 * 보드 하나 고르기. 사용자가 이번 말에 수업 보드를 이름으로 짚었으면(courseBoardNamedIn) 모델이 다른 보드를 넣어도
 * 사용자 말이 이긴다. 모델은 화면 메모에 있는 연 보드 이름·id를 board에 넣곤 한다(2026-12-12 #694 뒤 햇살중 재측정:
 * 빈 board일 때만 고쳐서 카드가 여전히 「2학년 과학 기말고사 대비」를 가리킴). 사용자가 그 보드 이름도 말했으면 그대로 둔다.
 */
export const pickBoard = (boards, query, openBoardId = "", { message = "", heard } = {}) => {
  const picked = pickBoardOf(boards, query, openBoardId, { message });
  return unheardBoard(boards, picked.board, { query, openBoardId, message, heard }) || picked;
};

/** 쓰기 도구가 고르는 보드. 누르지 않은 앞 카드를 고치는 턴이면 그 카드의 보드를 이어받는다(core/openCard.js). */
export const pickBoardFor = (ctx, toolName, boards, query) => {
  const { name, heard } = boardOnCard(ctx, toolName, query);
  return pickBoard(boards, name, ctx.pageContext?.boardId, { message: ctx.userMessage ?? ctx.message ?? "", heard });
};

/**
 * 모델이 고른 보드가 대화에 근거가 없으면 묻는다(#1194 47R). 사용자가 보드를 말하지 않았는데 모델이 board 칸에
 * 공용 보드(「Altsis 개발팀」)를 넣어 활동 카드를 만들었다. 고른 보드 이름·id가 사용자 말이나 앞 대화(heard)에 있거나,
 * 연 보드·방금 만든 보드이거나, 보드가 하나뿐이면 그대로 둔다. 아니면 사용자 말에 맞는 보드들을 후보로 돌려준다(targets.js와 같은 셈).
 * heard를 넘긴 쓰기 도구만 본다(읽기 도구는 보드를 골라 읽어도 아무것도 바뀌지 않는다).
 */
const unheardBoard = (boards, board, { query, openBoardId, message, heard }) => {
  if (typeof heard !== "string" || !board || !String(query || "").trim() || !Array.isArray(boards) || boards.length < 2) return null;
  if (String(board._id) === String(openBoardId || "") || saysJustMade(message)) return null;
  const loose = ungroundedChoice(boards, board, { nameOf: boardLabel, idOf: (one) => String(one._id), said: String(message || ""), seen: heard });
  return loose ? { ...fitting(loose.fits, boards, saidBoardPhrase(message)?.phrase || String(query).trim()), unheard: true } : null;
};

const pickBoardOf = (boards, query, openBoardId = "", { message = "" } = {}) => {
  const picked = pickBoardBy(boards, query, openBoardId, { message });
  // 사용자가 「이 보드」라고 했는데 모델이 넣은 이름이 맞는 보드가 없으면, 연 보드를 두고 되묻지 않는다(#1494).
  const open = picked.missed && pointsAtOpenBoard(message) && boards?.find((board) => String(board?._id) === String(openBoardId || ""));
  if (open) return { board: open };
  // 사용자가 이름으로 짚은 보드(「나의 보드」)가 없으면 아무 보드나 고르지 않는다. 보드가 하나뿐이면 그것을 고르던 규칙과
  // 모델이 넣은 다른 보드 이름이 사용자 말을 이겼다(2026-12-16 기준선). said가 있으면 부르는 쪽이 고르는 카드를 낸다(saidBoard.js).
  const missing = !picked.error && !saysJustMade(message) && missingSaidBoard(boards, message);
  if (missing) return { candidates: shortlist(boards), missed: true, said: missing };
  // 사용자는 보드를 말하지 않았는데 모델이 넣은 이름이 없고, 쓸 수 있는 보드가 하나뿐이면 그 보드다. 보기 하나로 되묻다
  // 멈췄다(2026-12-16 기준선 3회차 activity-parent-survey). 카드가 보드 이름을 보이니 사용자가 확인한다.
  // 목록 화면에 없는 보드(관리자가 주소로만 여는 보드)는 후보에서 빠지므로, 남은 후보가 하나여도 그 보드다. 보기 하나로
  // 되물으려다 ask_user가 거절되고 멈췄다(2026-12-16 기준선 8회차 activity-parent-survey).
  if (picked.missed && boards?.length === 1) return { board: boards[0] };
  // id로 짚은 보드(누를 때의 확정 보드)를 못 찾았으면 다른 보드로 바꾸지 않는다.
  if (picked.candidates?.length === 1 && !picked.said && (picked.missed || !String(query || "").trim())) return { board: picked.candidates[0] };
  const named = courseBoardNamedIn(boards, message);
  if (!named || picked.board === named) return picked;
  const said = squash(message);
  if (picked.board && said.includes(squash(boardLabel(picked.board)))) return picked;
  return picked.error ? picked : { board: named };
};

/** 보드 이름 뒤에 붙는 흔한 말("보드", "수업 게시판", 조사). 이것만 남으면 그 보드를 말한 것으로 본다. */
const GENERIC_REST = /^(?:의|에|에서|으로|로|보드|게시판|board|수업|방)*$/;

/**
 * 요청한 이름 안에 보드 이름이 들어 있고, 나머지가 흔한 말뿐일 때만 그 보드다. "2학년 과학 Alt Board"를
 * 「2학년 과학」 보드로 조용히 고르면 카드는 다른 보드에 만들고 답은 말한 보드 이름을 적었다(#773).
 */
const nameWithGenericRest = (query, label) => {
  const said = squash(query);
  const name = squash(label);
  if (!name || !said.includes(name)) return false;
  return GENERIC_REST.test(said.replace(name, ""));
};

/** 보드 이름 칸에 넣은 말이 이름이 아니라 지금 연 보드를 가리키는 말뿐인가("이 보드", "현재 보드에", "여기"). 말 목록으로 본다. */
const HERE_WORDS = ["이", "지금", "현재", "여기", "열린", "연", "이번"];
const BOARD_WORDS = ["", "보드", "게시판"];
const TAIL_WORDS = ["", "의", "에", "에서", "으로", "로"];
const HERE_NAMES = new Set(HERE_WORDS.flatMap((here) => BOARD_WORDS.flatMap((board) => TAIL_WORDS.map((tail) => `${here}${board}${tail}`))));
const onlyPointsHere = (query) => !!squash(query) && HERE_NAMES.has(squash(query));

const pickBoardBy = (boards, query, openBoardId = "", { message = "" } = {}) => {
  const list = Array.isArray(boards) ? boards : [];
  if (!list.length) {
    return {
      error:
        "활동을 만들 곳이 없습니다. 이 학교에 내가 관리자·작성자인 보드가 없고, 이번 학기 내가 가르치는 수업도 없습니다. 보드 화면의 「보드 생성」으로 보드를 먼저 만들어야 합니다.",
    };
  }
  // 모델이 board 칸에 「이 보드」를 그대로 넣으면 이름 찾기에 빠져 보드를 다시 물었다(#1494). 지금 연 보드를 뜻한다.
  const text = onlyPointsHere(query) ? "" : String(query || "").trim();
  // "방금 만든 보드"는 이름 대신 만든 때로 고른다(#1376). 모델이 그 말을 board에 넣어도 같다.
  const recent = (!text || saysJustMade(text)) && justMadeBoard(list, `${message} ${text}`);
  if (recent) return { board: recent };
  if (!text || saysJustMade(text)) {
    const named = courseBoardNamedIn(list, message);
    if (named) return { board: named };
    const open = list.find((board) => String(board._id) === String(openBoardId || ""));
    if (open) return { board: open };
    if (list.length === 1) return { board: list[0] };
    return { candidates: shortlist(list) };
  }
  if (ID_RE.test(text) || text.startsWith(COURSE_TARGET_PREFIX)) {
    const byId = list.find((board) => String(board._id) === text);
    return byId ? { board: byId } : { candidates: shortlist(list) };
  }
  const exact = list.filter((board) => squash(boardLabel(board)) === squash(text));
  if (exact.length === 1) return { board: exact[0] };
  const pattern = titlePattern(text);
  const partial = list.filter((board) => pattern?.test(boardLabel(board)) || nameWithGenericRest(text, boardLabel(board)));
  if (partial.length === 1) return { board: partial[0] };
  if (partial.length > 1) return fitting(partial, list, text);
  return { candidates: shortlist(list), missed: true };
};

/** 고를 보드가 여럿일 때 모델에게 주는 말. 목록은 이름만(보드 안의 글·명단은 넣지 않는다). */
export const boardChoiceNote = (candidates, { missed = false, query = "" } = {}) => {
  const names = candidates
    .map((board) => `「${boardLabel(board)}」${board.course ? "(수업 보드 새로 만듦)" : ""}`)
    .join(", ");
  const lead = missed ? `「${String(query).slice(0, 40)}」 이름의 보드를 찾지 못했습니다.` : "어느 보드에 만들지 정해야 합니다.";
  return `${lead} 활동을 만들 수 있는 보드: ${names}. 사용자에게 어느 보드인지 한 문장으로 묻고, 답을 받으면 board에 그 이름을 넣어 다시 부르세요.`;
};

/**
 * 글을 옮길 수 있는 보드(내가 글을 쓸 수 있는 보드, 지금 보드 빼고). 옮길 보드를 말하지 않은 move는 저장 카드를 만들지 않고
 * 이 목록만 돌려준다. "옮길 후보만 보여 줘"에 후보를 읽을 길이 없어 모델이 엉뚱한 보드 만들기 카드를 냈다(#1261).
 */
export const moveChoices = (boards, from, post, postNote = "") => {
  const names = (boards || [])
    // 보드 목록 화면에 없는 보드(관리자가 주소로만 여는 보드)는 후보가 아니다. 화면에 1개인데 7곳을 셌다(#1261 19라운드).
    .filter((board) => String(board?._id) !== String(from?._id) && !String(board?._id).startsWith(COURSE_TARGET_PREFIX) && !isOffList(board))
    .map((board) => `「${boardLabel(board)}」`);
  const title = post?.title ? quoteWith(post.title, "을/를") : "지금 보드의 글을";
  // 글을 아직 고르지 못했어도 후보는 보드로 정해진다. 옮길 글의 사정은 따로 한 문장으로.
  const note = postNote ? ` 옮길 글은 아직 정하지 못했습니다(${String(postNote).replace(/[.。]\s*$/, "").slice(0, 160)}).` : "";
  return {
    read: true,
    summary: (names.length
      ? `${title} 옮길 수 있는 보드(내가 글을 쓸 수 있는 보드, 지금 보드 빼고) ${names.length}곳: ${names.join(", ")}. 아직 옮기지 않았고 카드도 만들지 않았습니다. 사용자가 보드를 고르면 to에 그 이름을 넣어 다시 부르세요.`
      : // 0곳에서 지금 보드 이름을 적으면 모델이 그 이름을 후보로 답했다(#1261 13·17라운드). 이름 없이 0곳만 준다.
        `${title} 옮길 수 있는 보드는 0곳입니다. 지금 보드 말고 내가 글을 쓸 수 있는 보드가 없습니다. 지금 보드는 후보가 아니니 어떤 보드 이름도 후보로 대지 말고 옮길 곳이 없다고 답하세요. 카드를 만들지 않았습니다.`) + note,
    // 답이 후보 수를 빠뜨리면 다시 쓰게 한다(core/counts). 이름도 함께 실어, 되돌려 쓸 때 지금 보드를 끼우지 않게 한다(#1261 30라운드).
    ...withMustSay([count({ what: "옮길 수 있는 보드", n: names.length, unit: "곳", names })]),
    choices: names,
  };
};
