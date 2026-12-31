/**
 * 「가정통신문 보드 열어 줘」는 모델 없이(Alt 0) 그 보드를 연다. 「화면」이라는 말이 없어 에이전트가 보드를 찾아 글까지 읽고 6 Alt를 썼다.
 * 「수강 현황 화면 열어 줘」처럼 메뉴·탭 이름을 부른 말도 같다(openScreen).
 * 이름이 꼭 같지 않으면 낱말이 겹치는 보드를 찾아 하나면 열고 여럿이면 고르게 한다(「진로 수업 활동 보드로 이동해줘」에 에이전트 넘김만 되풀이했다).
 * 비슷한 것도 없으면 「…로 이동해 줘」는 보드 화면을 권하고, 「열어 줘」는 null이라 하던 길로 간다(「새 보드 열어 줘」는 만들어 달라는 말이다).
 */
import { say } from "../../core/say.js";
import { allowListedTool } from "../../policy/skillGate.js";
import { asksForTab, boardAsked, boardsAsked, findsBoard, goesToBoard, guideContentsAsked, screenAsked } from "../../routing/screenSkill.js";
import readBoardPosts from "../../tools/defs/readBoardPosts.tool.js";
import { loadReadableBoards } from "../../tools/lib/boardPosts.js";
import { boardLabel, isOffList } from "../../tools/lib/boardTargets.js";
import searchProductGuide from "../../tools/defs/searchProductGuide.tool.js";
import { guideContentsPage, pageNamed } from "../../tools/lib/guidePick.js";
import { boardListPath, boardPath, pageLink } from "../../tools/lib/screenPaths.js";

const BOARD = "보드";
const squash = (text) => String(text || "").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
/** 이름 끝의 「보드」는 있어도 없어도 같은 보드다 */
const bare = (text) => (squash(text).endsWith(BOARD) ? squash(text).slice(0, -BOARD.length) : squash(text));

/** 이름이 같은 보드, 없으면 이름에 그 말이 든 보드. 하나로 정해지지 않으면 null */
export const boardNamed = (boards, name) => {
  const wanted = bare(name);
  if (wanted.length < 2) return null;
  const same = boards.filter((board) => bare(boardLabel(board)) === wanted);
  const near = same.length ? same : boards.filter((board) => bare(boardLabel(board)).includes(wanted));
  return near.length === 1 ? near[0] : null;
};

const MAX_NEAR = 5;
const words = (text) => String(text || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2 && word !== BOARD);

/**
 * 부른 이름과 낱말이 겹치는 보드들. 여러 보드에 흔한 낱말(「수업」「활동」)은 가볍게, 드문 낱말(「진로」)은 무겁게 센다.
 * 띄어쓰기가 달라도 걸리게 두 쪽에서 본다. 가장 가까운 것의 절반이 안 되는 보드는 뺀다.
 */
export const boardsNear = (boards, name) => {
  const wanted = bare(name);
  const shared = boards.map((board) => {
    const label = bare(boardLabel(board));
    return new Set([...words(name).filter((word) => label.includes(word)), ...words(boardLabel(board)).filter((word) => wanted.includes(word))]);
  });
  const weight = (word) => 1 / shared.filter((set) => set.has(word)).length;
  const scored = boards.map((board, at) => ({ board, score: [...shared[at]].reduce((sum, word) => sum + weight(word), 0) })).sort((a, b) => b.score - a.score);
  const best = scored[0]?.score || 0;
  return best ? scored.filter(({ score }) => score > best / 2).slice(0, MAX_NEAR).map(({ board }) => board) : [];
};

const boardLink = (board) => pageLink(boardLabel(board), boardPath(board._id));

/** @returns {Promise<{ text: string, links: object[], toolNames: string[] } | null>} */
export const openBoard = async ({ prepared, skillGate }) => {
  const { ctx = {}, input = {} } = prepared;
  const name = boardAsked(input.message);
  if (!name || input.writeTurn || input.files?.length || !allowListedTool(readBoardPosts, skillGate)) return null;
  const boards = (await loadReadableBoards(ctx)).map((entry) => entry.board).filter((board) => !isOffList(board));
  const named = boardNamed(boards, name);
  const near = named ? [named] : findsBoard(input.message) ? boardsNear(boards, name) : [];
  if (near.length === 1) return { text: say("say.turn.openBoard", { board: boardLabel(near[0]) }).text, links: [boardLink(near[0])], toolNames: [] };
  if (near.length) return { text: say("say.turn.pickBoard").text, links: near.map(boardLink), toolNames: [] };
  if (!goesToBoard(input.message)) return null;
  return { text: say("say.turn.noBoard").text, links: [pageLink(BOARD, boardListPath())], toolNames: [] };
};

/** 부른 이름이 메뉴·탭 이름과 꼭 같으면 그 화면을 연다. 아니면 null이고 안내 스킬이 찾는다(guideDelegate.js). */
export const openScreen = ({ prepared, skillGate }) => {
  const { ctx = {}, input = {} } = prepared;
  const contents = guideContentsAsked(input.message);
  const name = screenAsked(input.message) || boardsAsked(input.message);
  if (!(name || contents) || input.writeTurn || input.files?.length || !allowListedTool(searchProductGuide, skillGate)) return null;
  const page = contents ? guideContentsPage() : pageNamed(name, ctx, { tab: asksForTab(input.message) });
  return page ? { text: say("say.turn.openScreen", { screen: page.title }).text, links: [page], toolNames: [] } : null;
};
