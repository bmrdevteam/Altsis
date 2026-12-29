/**
 * 같은 이름 양식(활동)이 여럿일 때 고르는 공통 길.
 * 예전에는 도구가 「맞는 양식이 여러 개」라는 글만 돌려주고 양식 id를 주지 않아, 모델이 「첫 번째·두 번째」 보기를
 * 지어 물은 뒤에도 같은 이름으로 다시 불러 같은 오류가 되풀이됐다(제출 요청 알림이 안 나감). 이제 후보마다 id와
 * 구별 단서(보드·만든 날)를 붙인 고르기(targets.js TargetChoice)를 만들고, 도구가 그것으로 보기마다 id(ref)가 달린
 * 카드(targetAsk)를 바로 만든다. 고른 보기의 ref가 다음 턴 기록에 남으므로 모델은 그 id로 다시 부른다.
 */
import { zonedParts } from "../../../utils/schoolTime.js";

const idOf = (value) => String(value?._id ?? value ?? "");
const clip = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);
const madeOn = (form, zone) => {
  if (!form?.createdAt) return "";
  const at = zonedParts(form.createdAt, zone); // 학교 시간대
  return `${at.month}. ${at.day}. 만듦`;
};

/**
 * @param {Array<{ form: object, board?: object }>} pairs 이름이 맞은 양식들(같은 양식이 여러 번 있어도 됨)
 * @param {string} query 사용자가 말한 이름
 * @param {{ zone?: string }} [opts]
 * @returns {{ reason: "ambiguous", what: string, query: string, candidates: { id: string, label: string }[] }}
 */
export const formChoiceOf = (pairs, query, { zone } = {}) => {
  const seen = new Set();
  const unique = (pairs || []).filter((pair) => {
    const id = idOf(pair?.form);
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  const base = unique.map((pair) => `${clip(pair.form?.title, 40)} (${clip(pair.board?.name, 20) || "보드"})`);
  const count = new Map();
  for (const label of base) count.set(label, (count.get(label) || 0) + 1);
  const candidates = unique.map((pair, i) => {
    const clue = count.get(base[i]) > 1 ? madeOn(pair.form, zone) : "";
    return { id: idOf(pair.form), label: clue ? `${base[i]} · ${clue}` : base[i] };
  });
  return { reason: "ambiguous", what: "활동", query: clip(query, 40), candidates };
};

/** 모델에게 줄 후보 글: 후보마다 id를 적고, 고른 것의 id로 다시 부르게 한다. */
export const formChoiceText = (choice, field) =>
  `맞는 양식이 ${choice.candidates.length}개입니다: ${choice.candidates
    .slice(0, 8)
    .map((one) => `${one.label} [id ${one.id}]`)
    .join(", ")}. 어느 것인지 사용자에게 묻고, 고른 양식의 id${field ? `를 ${field}에 그대로 넣어` : "로"} 다시 부르세요. 같은 이름으로 다시 부르면 또 막힙니다.`;
