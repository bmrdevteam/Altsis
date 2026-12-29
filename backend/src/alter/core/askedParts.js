/**
 * 「종목 4개, 시간표, 역할 분담, 안전 계획, 눈 올 때 대안까지」처럼 늘어놓아 부탁한 항목 가운데 문서에 없는 것을 찾는다. No domain imports.
 * 2026-12-28 office 32차 of-event-plan: 「안전 계획」이 없는데 답은 「유의 사항」을 담았다고만 하고 더 다듬을지 물었다.
 */
const UNTIL = "까지";
const MIN_ITEMS = 3;
const MAX_WORDS = 4;
const HEADING = /^\s*(?:#{1,6}\s|\*\*[^*]+\*\*)/;

const wordsOf = (item) => item.split(/\s+/).filter((word) => word && !/\d/.test(word));

/** 쉼표로 셋 넘게 늘어놓고 「까지」로 맺은 항목들. 날짜·시각의 「까지」는 숫자로 끝나 걸러진다. */
export const askedParts = (request) =>
  String(request || "")
    .split(/[.\n!?]/)
    .flatMap((sentence) => {
      const end = sentence.lastIndexOf(UNTIL);
      const items = end < 0 ? [] : sentence.slice(0, end).split(",").map((one) => one.trim());
      if (items.length < MIN_ITEMS) return [];
      const parts = items.map((item) => ({ item, words: wordsOf(item) }));
      return /\d\p{L}?$/u.test(items[items.length - 1]) ? [] : parts.filter(({ words }) => words.length && words.length <= MAX_WORDS && words.every((word) => /^\p{L}+$/u.test(word)));
    });

/** 한 줄에 항목의 낱말이 다 있거나, 제목에 항목의 첫 낱말이 있으면 담은 것으로 본다. */
export const missingAsked = (request, content) => {
  const lines = String(content || "").split("\n");
  return askedParts(request)
    .filter(({ words }) => !lines.some((line) => words.every((word) => line.includes(word)) || (HEADING.test(line) && line.includes(words[0]))))
    .map(({ item }) => item);
};

const LABELED = /^\s*[-*•]?\s*(\p{L}[\p{L} ·]{1,11}?)\s*[:：]\s*\S/u;
const MIN_LABELS = 3;
/**
 * 「기간: … / 대상: … / 기대 효과: …」처럼 이름표를 단 글을 붙여 넣고 고쳐 달라고 했는데 문서에서 통째로 빠진 이름표.
 * 지난해 계획서를 올해 것으로 바꾸며 「기대 효과」 줄을 말없이 뺀 판이 45판 가운데 25판이었다(2026-12-29 ch-13a).
 * 절반 넘게 없으면 빠뜨린 것이 아니라 한 사람·한 반 몫만 쓴 글이다. 「한 명씩 써 줘」의 동이 부모님 글을 「별이, 산이 줄이 빠졌다」고
 * 돌려보내, 남의 결과를 넣으라고 시켰다(2026-12-29 ch-52a, 아홉 판 모두).
 */
export const missingGiven = (request, content) => {
  const labels = [...new Set(String(request || "").split("\n").map((line) => line.match(LABELED)?.[1].trim()).filter(Boolean))];
  const doc = String(content || "").replace(/\s/g, "");
  const lost = labels.filter((label) => !doc.includes(label.slice(0, 2)));
  return labels.length < MIN_LABELS || lost.length * 2 > labels.length ? [] : lost;
};
