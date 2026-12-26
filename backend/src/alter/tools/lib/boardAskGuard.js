/**
 * 놓을 보드를 모델이 말로 묻기 전에 만들기 도구를 부르게 한다(2026-12-26 teacher tc-card-fix·tc-new-bundle).
 *
 * 만들기 도구는 보드를 몰라도 받는다: 쓸 수 있는 보드가 하나면 그 보드로 카드를 내고, 여럿이면 문항 초안을 보이며 보기로 묻는다.
 * 모델이 먼저 「어느 보드에 만들까요? 보드 이름을 알려 주세요」라고 물으면 사용자는 쓸 문항도 보기도 못 보고 턴이 끝났다.
 * 한 턴에 한 번만 돌려보낸다.
 */
import { asksToWrite } from "../../routing/rules/intent.js";

const PICKS_BOARD = new Set(["create_activity", "write_post", "use_template"]);
const DEFAULT_MAKER = "create_activity";
const BOARD = "보드";

/** 보드를 말하지 않고 만들어 달라는 턴에는 부르기 전에 알린다. 되돌린 뒤에 알리면 모델 호출이 한 번 더 든다(tc-new-bundle 네 회차 모두). */
export const boardlessNote = async (ctx, message) =>
  asksToWrite(message) && !message.includes(BOARD)
    ? { facts: "활동(퀴즈·설문·신청)을 놓을 보드를 모르면 ask_user로 묻지 말고 create_activity의 board를 비운 채 문항까지 채워 부릅니다. 코드가 보드를 찾거나 보기로 묻습니다." }
    : "";

export const boardAskFirst = (ctx = {}, { question = "", options = [], nextTool = "" } = {}) => {
  const facts = ctx.turnFacts;
  if (!facts || facts.boardAskRedirected || typeof facts.hasTool !== "function" || !String(question).includes(BOARD)) return null;
  // 보기에 실제 보드(ref)가 둘 이상이면 이미 찾아서 고르게 하는 물음이다.
  if ((Array.isArray(options) ? options : []).filter((one) => one?.ref).length > 1) return null;
  const named = String(nextTool || "").trim();
  const tool = PICKS_BOARD.has(named) ? named : named ? "" : DEFAULT_MAKER;
  if (!tool || !facts.hasTool(tool)) return null;
  facts.boardAskRedirected = true;
  const note = `카드를 보이지 않았습니다. 보드는 묻지 말고 board를 비운 채 ${tool}에 내용을 모두 채워 부르세요. 쓸 수 있는 보드가 하나면 그 보드로 확인 카드가 나오고, 여럿이면 쓴 내용과 함께 보기로 묻습니다. 모르는 이름은 「(추후 안내)」로 두고 답에서 알리세요.`;
  return { summary: note, error: note, redo: true, redoWith: tool, display: "보드를 찾아 카드로 만드는 중" };
};
