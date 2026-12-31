/**
 * 「가정통신문 보드 열어 줘」는 모델 없이(Alt 0) 그 보드를 연다. 「화면」이라는 말이 없어 에이전트가 보드를 찾아 글까지 읽고 6 Alt를 썼다.
 * 「수강 현황 화면 열어 줘」처럼 메뉴·탭 이름을 부른 말도 같다(openScreen).
 * 이 사람이 볼 수 있는 보드 하나가 이름으로 정해질 때만 연다. 아니면 null이고 하던 길로 간다(「새 보드 열어 줘」는 만들어 달라는 말이다).
 */
import { say } from "../../core/say.js";
import { allowListedTool } from "../../policy/skillGate.js";
import { asksForTab, boardAsked, boardsAsked, screenAsked } from "../../routing/screenSkill.js";
import readBoardPosts from "../../tools/defs/readBoardPosts.tool.js";
import { loadReadableBoards } from "../../tools/lib/boardPosts.js";
import { boardLabel, isOffList } from "../../tools/lib/boardTargets.js";
import searchProductGuide from "../../tools/defs/searchProductGuide.tool.js";
import { pageNamed } from "../../tools/lib/guidePick.js";
import { boardPath, pageLink } from "../../tools/lib/screenPaths.js";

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

/** @returns {Promise<{ text: string, links: object[], toolNames: string[] } | null>} */
export const openBoard = async ({ prepared, skillGate }) => {
  const { ctx = {}, input = {} } = prepared;
  const name = boardAsked(input.message);
  if (!name || input.writeTurn || input.files?.length || !allowListedTool(readBoardPosts, skillGate)) return null;
  const boards = (await loadReadableBoards(ctx)).map((entry) => entry.board).filter((board) => !isOffList(board));
  const board = boardNamed(boards, name);
  if (!board) return null;
  const label = boardLabel(board);
  return { text: say("say.turn.openBoard", { board: label }).text, links: [pageLink(label, boardPath(board._id))], toolNames: [] };
};

/** 부른 이름이 메뉴·탭 이름과 꼭 같으면 그 화면을 연다. 아니면 null이고 안내 스킬이 찾는다(guideDelegate.js). */
export const openScreen = ({ prepared, skillGate }) => {
  const { ctx = {}, input = {} } = prepared;
  const name = screenAsked(input.message) || boardsAsked(input.message);
  if (!name || input.writeTurn || input.files?.length || !allowListedTool(searchProductGuide, skillGate)) return null;
  const page = pageNamed(name, ctx, { tab: asksForTab(input.message) });
  return page ? { text: say("say.turn.openScreen", { screen: page.title }).text, links: [page], toolNames: [] } : null;
};
