/**
 * 작업 전에 「내 AI에 맡기기」를 고른 턴의 요청 글(2026-12-19 사용자: 「작업 전에 고르게 바꿔」).
 *
 * 무엇을 만들지는 대개 몇 번 주고받으며 정해진다. 「새 문서를 만들고 싶어요」 → Alter가 보기 카드로 종류를 묻고 →
 * 「글 문서」 → Alter가 주제·날짜를 묻고 → 선생님이 내용을 적는다. 이때 맡기기를 고르면 마지막 말만으로는
 * 개인 AI가 무엇을 쓸지 모른다. 그래서 Alter가 되묻던 말을 거슬러 처음 요청까지 함께 싣는다.
 *
 * 거슬러 가는 기준은 낱말이 아니라 화면이 기록에 남기는 표시다(alterUi/historyForSkill.ts·historyWindow.ts·draftHistory.ts).
 * - 보기 카드로 물은 말(「[보인 보기]」 줄)은 늘 되물음이다.
 * - 초안을 낸 말(「[작성한 …」 머리)과 확인 카드가 달린 말(「[확인 카드…」)은 끝난 일이라 거기서 멈춘다.
 * - 그 밖의 Alter 말은 짧으면 되물음으로 본다. 긴 말은 답이라 멈춘다.
 */
import { TAG_HEAD as CARD_MARK } from "../agent/pendingCard.js";
import { BRIEF_MAX } from "./contract.js";

const ASK_MARK = "[보인 보기]";
const DRAFT_MARK = "[작성한 ";
const EARLIER_MARK = "[이전 ";
/** 이보다 긴 Alter 말은 되물음이 아니라 답으로 본다. */
export const QUESTION_MAX = 600;
const MAX_HOPS = 4;
const QUOTE_MAX = 300;

const textOf = (value) => (typeof value === "string" ? value.trim() : "");

/** 기록 줄 하나가 아직 일을 정하는 중인 Alter의 되물음인가. */
export const isAsking = (content) => {
  const text = textOf(content);
  if (!text || text.includes(DRAFT_MARK) || text.includes(CARD_MARK) || text.startsWith(EARLIER_MARK)) return false;
  return text.includes(ASK_MARK) || text.length <= QUESTION_MAX;
};

/** 되물음 한 줄: 보기 표시는 「보기:」로, 줄바꿈은 띄어쓰기로. */
const quoteAsk = (content) => {
  const text = textOf(content).split(ASK_MARK).join("보기:").replace(/\s+/g, " ");
  return text.length <= QUOTE_MAX ? text : `${text.slice(0, QUOTE_MAX - 1)}…`;
};

/**
 * @param {string} message 이번 말
 * @param {{ role: string, content: string }[]} history 화면이 보낸 기록
 * @returns {string} 개인 AI에 보낼 요청 글(가리기 전). 길면 앞(처음 요청)과 끝(이번 말)을 남긴다.
 */
export const handoffRequest = (message, history) => {
  const lines = [textOf(message)];
  const rows = Array.isArray(history) ? history : [];
  let i = rows.length - 1;
  for (let hop = 0; hop < MAX_HOPS && i >= 1; hop += 1) {
    const asked = rows[i];
    const before = rows[i - 1];
    if (asked?.role !== "assistant" || before?.role !== "user" || !isAsking(asked.content)) break;
    const said = textOf(before.content);
    if (!said) break;
    lines.unshift(said, `(Alter가 물음: ${quoteAsk(asked.content)})`);
    i -= 2;
  }
  const text = lines.filter(Boolean).join("\n");
  if (text.length <= BRIEF_MAX) return text;
  const head = lines[0].slice(0, Math.floor(BRIEF_MAX / 3));
  return `${head}\n…\n${text.slice(-(BRIEF_MAX - head.length - 3))}`;
};
