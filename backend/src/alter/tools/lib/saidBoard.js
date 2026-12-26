/**
 * 사용자가 이번 말에서 이름으로 짚은 보드("나의 보드에", "과학반 보드에서")가 고를 수 있는 보드 중에 없는지 본다.
 *
 * 2026-12-16 기준선 측정(gemini-3.5-flash-lite): 측정 계정에는 「Altsis 개발팀」 보드 하나뿐인데 "나의 보드에 … 글 써 줘"에
 * 모델이 board를 비우거나 그 보드 이름을 넣어, 보드가 하나면 그것을 고르는 규칙으로 카드가 「Altsis 개발팀」에 쓰겠다고 했다.
 * 사용자 확인: 「나의 보드」는 그 보드가 아니다. 말한 보드가 없으면 아무 보드나 고르지 않고 코드가 고르는 카드를 낸다.
 *
 * 말 규칙은 정규식이 아니라 낱말·말 목록으로 둔다(한국어 정규식 래칫). 도메인을 import하지 않는다.
 */

import { kindOf, kindsOf } from "../../core/sayLine.js";
import crypto from "crypto";
import { quoteWith } from "../../core/particle.js";

const squash = (text) => String(text || "").replace(/\s+/g, "").toLowerCase();
const MARKERS = ["보드", "게시판"];
/** 보드 말 바로 뒤에 붙는 조사. 이것 말고 다른 글자가 붙으면("보드판", "보드게임") 보드 이름 말이 아니다. */
const TAILS = new Set(["", "에", "에서", "에다", "에다가", "에는", "에도", "의", "로", "으로", "을", "를", "은", "는", "이", "가", "도", "만"]);
/** 이름이 아니라 가리키는 말·꾸미는 말. 연 보드·방금 만든 보드·수업 보드는 다른 규칙이 본다. */
const NOT_NAMES = new Set([
  "이", "그", "저", "요", "지금", "현재", "여기", "거기", "열린", "연", "이번", "새", "새로", "방금", "아까", "다른", "수업", "학교",
  "우리", "해당", "같은", "모든", "전체", "어느", "무슨", "어떤", "한", "두", "각", "그런", "이런", "첫", "그냥", "다음", "앞", "위",
  "키", "대시", "화이트", "스코어", "온", "화상",
]);
/** 앞 낱말이 이렇게 끝나면 따로 떨어진 말이다("글을 보드에", "관리하는 보드", "만든 보드"). */
const LOOSE_ENDS = ["을", "를", "이", "가", "은", "는", "도", "와", "과", "에", "던", "든", "된", "한", "고", "서", "면"];
/** "나의 보드", "내 보드": 이 이름의 보드가 실제로 있지 않으면 없는 보드다. 만든 사람으로 짐작하지 않는다. */
const MINE = new Set(["나", "내", "제", "저", "나만"]);

const stripOf = (word) => (word.endsWith("의") && word.length > 1 ? word.slice(0, -1) : word);

/** 말에서 "○○ 보드"의 ○○와 그 말 그대로(「나의 보드」). 여럿이면 처음 것. */
export const saidBoardPhrase = (message) => {
  const words = String(message || "").split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i += 1) {
    for (const marker of MARKERS) {
      const at = words[i].indexOf(marker);
      if (at < 0) continue;
      const tail = words[i].slice(at + marker.length).replace(/[.,!?'"」』)]+$/, "");
      if (!TAILS.has(tail)) continue;
      const glued = words[i].slice(0, at).replace(/^[「『'"(]+/, "");
      // 앞 낱말이 문장부호로 끝나면 앞 문장·앞 구절의 끝이다(#1915: 「…지워 줘. 보드는 아직 지우지 마.」의 「줘. 보드」).
      const prev = i > 0 && !/[.,!?;:。]$/.test(words[i - 1]) ? words[i - 1].replace(/^[「『'"(]+/, "") : "";
      const before = glued || prev;
      if (!before) continue;
      if (!glued && LOOSE_ENDS.some((end) => before.endsWith(end) && !(end === "이" && before.length <= 1))) continue;
      const name = stripOf(before);
      if (!name || NOT_NAMES.has(name)) continue;
      return { name, mine: MINE.has(name), phrase: `${before} ${marker}` };
    }
  }
  return null;
};

const labelOf = (board) => String(board?.name || board?.title || "");

/**
 * 사용자가 이름으로 짚은 보드가 boards에 없으면 그 말(「나의 보드」), 있거나 짚지 않았으면 null.
 * 사용자 말에 어느 보드 이름이 통째로 들어 있으면 짚은 것으로 보지 않는다(그 보드는 이름으로 고른다).
 */
export const missingSaidBoard = (boards, message) => {
  const said = saidBoardPhrase(message);
  if (!said) return null;
  const labels = (Array.isArray(boards) ? boards : []).map((board) => squash(labelOf(board))).filter(Boolean);
  const flat = squash(message);
  if (labels.some((label) => label.length >= 2 && flat.includes(label))) return null;
  const name = squash(said.name);
  const phrase = squash(said.phrase);
  const found = said.mine
    ? labels.some((label) => label.includes(phrase) || label === name)
    : labels.some((label) => label.includes(name) || (label.length >= 2 && name.includes(label)));
  return found ? null : said.phrase;
};

/**
 * 말한 보드가 없을 때 코드가 만드는 고르는 카드. 보기는 고를 수 있는 보드(앞 6곳)와, 쓰기면 「새 보드 만들기」.
 * 모델이 후보 이름을 옮겨 적어 묻거나, 아무 보드나 고르거나, 묻지 않고 보드를 만드는 일을 막는다.
 * lead: 이미 만든 결과물(활동 문항 초안 등). 답에서 질문 앞에 보인다(재료가 있으면 결과물 먼저, 놓을 곳만 묻기).
 * @returns {{ ask: object|null, summary: string, error: string }} error는 summary와 같다(부르는 쪽이 오류로 돌려줌).
 */
/** 「어느 보드에 …까요?」의 동사(what)별 종류 꼬리. 모르는 동사면 종류를 싣지 않는다(원문 그대로 보인다). */
/** 읽을 곳이면 「에서」, 쓸 곳이면 「에」. */
const boardJosa = (what) => (what === "볼" ? "에서" : "에");
const BOARD_VERBS = { 볼: "See", 쓸: "Write", 만들: "Make", 할: "Do" };
const boardKind = (head, what, params = {}) => (BOARD_VERBS[what] ? kindOf(`read.ask.${head}${BOARD_VERBS[what]}`, params) : undefined);

export const missingBoardAsk = (ctx, { phrase, candidates = [], what = "할", allowNew = true, lead = "" } = {}) => {
  const list = (Array.isArray(candidates) ? candidates : []).slice(0, 6);
  const names = list.map((board) => `「${labelOf(board) || "보드"}」`).join(", ");
  const summary =
    `사용자가 말한 ${quoteWith(phrase, "은/는")} 이 사용자가 고를 수 있는 보드 중에 없습니다(고를 수 있는 보드: ${names || "없음"}). ` +
    "보드를 고르는 카드를 띄웠습니다. 다른 보드를 대신 고르거나 보드를 만들지 말고, 그 보드를 찾지 못해 어디에 " +
    `${what}지 물었다고 한두 문장으로 답하세요. 아직 아무것도 저장하지 않았습니다.`;
  const interactive = !ctx?.mode || ctx.mode === "chat";
  if (!interactive || ctx?.decideForMe || (!list.length && !allowNew)) return { ask: null, summary, error: summary };
  const options = [
    ...list.map((board) => ({ label: (labelOf(board) || "보드").slice(0, 60), ref: String(board._id) })),
    ...(allowNew ? [{ label: "새 보드 만들기", description: `「${phrase}」 이름으로 새 보드를 만들어요`, ...kindsOf({ label: kindOf("read.ask.newBoard"), description: kindOf("read.ask.newBoardDesc", { name: phrase }) }) }] : []),
  ];
  return {
    summary,
    error: summary,
    ask: {
      id: crypto.randomBytes(8).toString("hex"),
      ...(lead ? { lead } : {}),
      question: `${quoteWith(phrase, "을/를")} 찾지 못했어요. 어느 보드${boardJosa(what)} ${what}까요?`,
      facts: `고를 수 있는 보드는 ${list.length}곳이에요.`,
      ...kindsOf({ question: boardKind("boardMissed", what, { name: phrase }), facts: kindOf("read.ask.boardCount", { n: list.length }) }),
      options,
      multiple: false,
      allowText: true,
      decideForMe: false,
    },
  };
};

/**
 * 보드를 말하지 않았거나 말한 이름이 여럿에 맞을 때 코드가 만드는 고르는 카드. missingBoardAsk와 같은 계약이다:
 * 모델에게 「사용자에게 한 문장으로 물으라」고 돌려주면 저가 모델은 ask_user를 잘못 부르거나 같은 쓰기를 다시 불러
 * 고리가 멈췄다(2026-12-17 기준선 r7·r8 activity-parent-survey: create_activity → ask_user 실패 → create_activity → all_failed).
 * 보기는 고를 수 있는 보드(앞 6곳)만. 새 보드는 이름을 모르니 내지 않는다.
 * @returns {{ ask: object|null, summary: string, error: string }|null} 후보가 둘 미만이면 null(부르는 쪽 원래 길).
 */
export const chooseBoardAsk = (ctx, { candidates = [], what = "할", query = "", missed = false, label = labelOf, note = () => "", lead = "" } = {}) => {
  const list = (Array.isArray(candidates) ? candidates : []).slice(0, 6);
  if (list.length < 2) return null;
  const names = list.map((board) => `「${label(board) || "보드"}」`).join(", ");
  const missedLead = missed && query ? `${quoteWith(String(query).slice(0, 40), "을/를")} 찾지 못했어요. ` : "";
  const summary =
    `어느 보드에 ${what}지 정해야 해서 보드를 고르는 카드를 띄웠습니다(고를 수 있는 보드: ${names}). ` +
    `보드를 대신 고르거나 같은 도구를 다시 부르지 말고, 어느 보드에 ${what}지 물었다고 한두 문장으로 답하세요. 아직 아무것도 저장하지 않았습니다.`;
  const interactive = !ctx?.mode || ctx.mode === "chat";
  if (!interactive || ctx?.decideForMe) return null;
  return {
    summary,
    error: summary,
    ask: {
      id: crypto.randomBytes(8).toString("hex"),
      ...(lead ? { lead } : {}),
      question: `${missedLead}어느 보드${boardJosa(what)} ${what}까요?`,
      facts: `고를 수 있는 보드는 ${list.length}곳이에요.`,
      ...kindsOf({ question: missedLead ? boardKind("boardMissed", what, { name: String(query).slice(0, 40) }) : boardKind("boardWhich", what), facts: kindOf("read.ask.boardCount", { n: list.length }) }),
      options: list.map((board) => ({
        label: (label(board) || "보드").slice(0, 60),
        ref: String(board._id),
        ...(note(board) ? { description: note(board).slice(0, 120) } : {}),
      })),
      multiple: false,
      allowText: true,
      decideForMe: false,
    },
  };
};
