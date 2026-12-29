/**
 * 이름 조건으로 고른 목록의 사실 문장(#1180).
 *
 * 2026-12-15 #1180: "이름에 「피클 시험」이 들어간 기록 항목"을 물었는데 맞는 항목이 0개였다.
 * 도구가 거르지 않은 목록을 돌려주자 Alter가 관계없는 항목 2개를 맞는 것처럼 표로 그렸다.
 * 거르기와 세기를 모델에 맡기지 않고 코드가 하고, 결과에 "맞는 수 / 전체 수"와 0개일 때의 전체 이름을 적는다.
 */

import { particle, quoteWith } from "./particle.js";

/** 띄어쓰기·대소문자를 무시한 비교용 이름. 화면 이름과 사용자가 친 이름의 띄어쓰기가 자주 다르다(#793). */
export const squashName = (value) => String(value ?? "").replace(/\s+/g, "").toLowerCase();

/** label에 query가 들어 있는지. query가 비면 모두 맞는다. */
export const nameHas = (label, query) => {
  const needle = squashName(query);
  return !needle || squashName(label).includes(needle);
};

const NAMES_MAX = 12;

const nameList = (names) => {
  const shown = names.slice(0, NAMES_MAX).map((name) => `「${name}」`).join(", ");
  return names.length > NAMES_MAX ? `${shown} 외 ${names.length - NAMES_MAX}개` : shown;
};

/**
 * 이름 조건 결과의 머리 문장. hits·all은 이름 목록.
 * 0개면 전체 이름을 적고(allLabel은 그 전체가 무엇인지), 다른 것을 맞는 것처럼 보이지 말라고 못 박는다.
 */
export const nameFilterFact = ({ noun, query, hits = [], all = [], allLabel = "전체" }) => {
  const head = `이름에 ${quoteWith(String(query).trim(), "이/가")} 들어간 ${noun}`;
  if (!hits.length) {
    const whole = all.length ? `${allLabel} ${all.length}개: ${nameList(all)}` : `${noun}${particle(noun, "이/가")} 하나도 없음`;
    return `${head}${particle(noun, "은/는")} 없습니다(${whole}). 조건에 맞는 것이 없으니 다른 ${noun}${particle(noun, "을/를")} 맞는 것처럼 보이거나 표로 그리지 말고, 없다고 답하세요.`;
  }
  return `${head} ${hits.length}개 / 전체 ${all.length}개: ${nameList(hits)}.`;
};
