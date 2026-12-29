/**
 * 사용자가 이번 말에 직접 적은 점수(「문항당 4점」, 「만점 20점」)가 확인 카드에 그대로 들어갔는가. No domain imports.
 *
 * 저가 모델은 값을 말로는 알아듣고도 도구 입력에 빠뜨렸고, 도구는 빈 값을 예전 값으로 채워 카드를 만들었다
 * (2026-12-12 햇살중 실측: "나머지는 문항당 4점으로"가 카드에 "1점"으로, 모델은 답에서 "카드를 누르지 마세요"라고만 함).
 * 카드는 사용자가 누르면 저장되므로, 사용자가 말한 값이 카드에 없으면 카드를 만들기 전에 모델에게 되돌린다.
 * 점수(점)만 본다: 시각·날짜·인원은 카드가 다른 모양(16:00, 12월 3일)으로 보여 같은 값을 놓친다.
 */

// 「5점 척도」는 점수가 아니라 문항 꼴이다(2026-12-16 기준선 8회차: 설문 만들기 카드가 「5점」이 없다고 되돌려져 멈춤).
const STATED = /(?<![\d.])(\d{1,4}(?:\.\d+)?)\s*점(?!\s*(에서|인\s*(걸|것|거)|이던|였던|이었던|짜리인|부터|척도))/g;

/** 사용자 말에 적힌 점수들(중복 없이, 바꾸기 전 값은 뺀다). */
export const statedScores = (text) => {
  const found = new Set();
  for (const match of String(text || "").matchAll(STATED)) found.add(match[1]);
  return [...found];
};

const shows = (card, number) => new RegExp(`(?<![\\d.])${number.replace(".", "\\.")}\\s*점`).test(card);

const SCORE_KEYS = new Set(["points", "score"]);
/** 저장할 입력에 점수 칸으로 든 수. */
const inputScores = (value, found = new Set()) => {
  if (!value || typeof value !== "object") return found;
  for (const [key, one] of Object.entries(value)) {
    if (SCORE_KEYS.has(key) && Number.isFinite(Number(one))) found.add(Number(one));
    else inputScores(one, found);
  }
  return found;
};

/**
 * 사용자 말의 점수 중 카드 글에도, 저장할 입력의 점수 칸에도 없는 것. 카드 요약은 합계(「자동 채점 60점」)만 적어,
 * 문항마다 20점을 바르게 넣은 퀴즈가 번번이 되돌아왔다(2026-12-26 측정 tc-card-explain).
 */
export const missingStatedScores = (message, card, input) => {
  const given = inputScores(input);
  return statedScores(message).filter((number) => !given.has(Number(number)) && !shows(String(card || ""), number));
};
