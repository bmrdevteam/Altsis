/**
 * 「두 번째 수업」처럼 바로 앞 답의 번호 목록을 차례로 가리키는 말을 코드가 그 줄로 풀어 준다. No domain imports.
 *
 * 저가 모델은 앞 답 목록에 값이 있어도 도구를 다시 부르고, 도구 결과(지금 계정의 수업 없음, 학교 전체 7개)를 따라
 * 「두 번째」를 엉뚱한 수업으로 읽었다(기준선 2회차 「2학년 수학」, 8회차 「창의융합 프로젝트」, 9회차 「담당 수업 없음」).
 * 가리키는 대상은 대화 기록에 이미 정해져 있으니 모델 판단에 맡기지 않고 턴 앞 사실로 준다.
 * 한글 정규식 대신 고정된 서수 낱말과 줄 앞 번호(숫자)만 본다.
 */

const ORDINALS = [
  [1, ["첫 번째", "첫번째"]],
  [2, ["두 번째", "두번째"]],
  [3, ["세 번째", "세번째"]],
  [4, ["네 번째", "네번째"]],
  [5, ["다섯 번째", "다섯번째"]],
  [6, ["여섯 번째", "여섯번째"]],
  [7, ["일곱 번째", "일곱번째"]],
  [8, ["여덟 번째", "여덟번째"]],
  [9, ["아홉 번째", "아홉번째"]],
  [10, ["열 번째", "열번째"]],
];
// 「둘째」·「마지막」은 「둘째 주」·「마지막으로」처럼 목록을 가리키지 않을 때가 많아 「…번째」만 본다.
const ENGLISH = [[1, "first"], [2, "second"], [3, "third"], [4, "fourth"], [5, "fifth"]];

/** 바로 앞 Alter 답(기록 끝에서 처음 만나는 assistant 줄). */
const lastAnswer = (history) => {
  if (!Array.isArray(history)) return "";
  for (let i = history.length - 1; i >= 0; i -= 1) {
    if (history[i]?.role === "assistant" && history[i].content) return String(history[i].content).slice(0, 4000);
  }
  return "";
};

/** 앞 답의 번호 목록: [{ n, text }]. 「1. …」·「1) …」 꼴만 본다. 번호가 1부터 이어지지 않으면 목록으로 보지 않는다. */
export const numberedItems = (text) => {
  const items = [];
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    const m = line.match(/^(\d{1,2})[.)]\s+(.+)$/);
    if (m) items.push({ n: Number(m[1]), text: m[2].trim() });
  }
  return items.every((item, i) => item.n === i + 1) ? items : [];
};

/** 이번 말이 가리키는 차례(1부터). 없으면 0. 서수가 둘 이상이면 하나로 정할 수 없어 0. */
const pointedOrder = (message) => {
  const text = String(message || "");
  const lower = text.toLowerCase();
  const found = new Set();
  for (const [n, words] of ORDINALS) if (words.some((w) => text.includes(w))) found.add(n);
  for (const [n, word] of ENGLISH) if (new RegExp(`\\b${word}\\b`).test(lower)) found.add(n);
  return found.size === 1 ? [...found][0] : 0;
};

/**
 * 가리킨 줄. 앞 답에 번호 목록이 없거나 그 차례가 목록 밖이면 null.
 * @returns {{ n: number, text: string, count: number } | null}
 */
export const listReferent = (message, history) => {
  const order = pointedOrder(message);
  if (!order) return null;
  const items = numberedItems(lastAnswer(history));
  if (items.length < 2) return null;
  const item = items[order - 1];
  return item ? { n: item.n, text: item.text.slice(0, 200), count: items.length } : null;
};

/** 턴 앞 사실. */
export const listReferentNote = (message, history) => {
  const item = listReferent(message, history);
  if (!item) return "";
  return (
    `이번 말이 차례로 가리키는 것은 바로 앞 답 목록(${item.count}줄)의 ${item.n}번 줄 「${item.text}」입니다. ` +
    "그 줄에 물은 값이 있으면 그 값으로 답하고, 도구로 다시 찾을 때도 이 대상을 찾으세요. 도구 결과에 이 대상이 없으면 다른 대상으로 바꾸지 말고 앞 답 기준이라고 밝히세요."
  );
};
