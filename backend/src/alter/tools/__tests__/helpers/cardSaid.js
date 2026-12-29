/**
 * 확인 카드의 요약·주석에 「종류와 값」이 붙었는지 보는 시험 도우미(#2728).
 * 영어 화면은 종류가 붙지 않은 요약·주석을 옮기지 못해 한국어 원문을 통째로 펼쳐 보인다(alterUi/OriginalText.tsx openWhole).
 * 화면에 보이는 칸만 본다: 표가 없는 카드는 요약, 표가 있는 카드는 표 아래 주석(요약은 표에 가려 보이지 않는다).
 * 일부만 옮긴 글(more — 원문을 접어 둔다)은 붙은 것으로 센다.
 */
import { saidOf } from "../../../core/say.js";

const stateOf = (text, given) => (!String(text || "").trim() ? "none" : given || saidOf(text) ? "said" : "plain");

/** @returns {{ table: boolean, summary: "said"|"plain"|"none", notes: string[] }} */
export const cardSaid = (plan) => {
  const cards = [plan?.card].flat().filter(Boolean);
  return { table: cards.length > 0, summary: stateOf(plan?.summary, plan?.i18n?.summary), notes: cards.map((card) => stateOf(card.note, card.i18n?.note)) };
};

/**
 * 대표 입력의 카드 계획: 보이는 요약·주석이 통째로 원문이면 실패한다. 카드가 아닌 계획(오류·읽기)이면 대표 입력이 아니다.
 * tool: 그 도구 이름(cardSaidCoverage.test.js가 쓰기 도구마다 이 검사가 하나는 있는지 글자로 센다).
 */
// eslint-disable-next-line no-unused-vars
export const expectCardSaid = (plan, tool = "") => {
  expect([plan?.error || "", plan?.read === true]).toEqual(["", false]);
  const got = cardSaid(plan);
  expect({ summary: got.table ? "table" : got.summary, plainNotes: got.notes.filter((one) => one === "plain").length, text: plan.summary }).toEqual({ summary: got.table ? "table" : "said", plainNotes: 0, text: plan.summary });
};
