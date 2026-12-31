/**
 * 이름으로 꼭 맞는 양식을 못 찾았을 때 가까운 것. 교사는 양식 이름 대신 「2-1 과학 과제」처럼 과목으로 부른다.
 * 「찾을 수 없습니다」만 돌려주면 모델이 이름을 바꿔 가며 다시 불렀다(2026-12-31 vsA2: 제출 현황 네 번, 한 턴 35 Alt).
 */
const NEAR_MOST = 8;
const idText = (value) => (value == null ? "" : String(value));
const hits = (words, text) => words.filter((word) => text.includes(word)).length;

/**
 * @param {Array<{ form: object, board: object }>} pairs 이 교사가 이미 볼 수 있는 양식
 * @param {string[]} words 찾는 말의 낱말(띄어쓰기를 뺀 것)
 * @returns {object[]} 과목 이름이 맞는 보드가 하나면 그 보드의 양식들, 아니면 낱말이 가장 많이 겹치는 양식들.
 * 이름만 알린다: 지운 활동을 말했는데 다른 활동의 현황을 주면 안 된다.
 */
export const nearForms = (pairs, words, fold) => {
  const rows = (pairs || []).map((pair) => {
    const inBoard = hits(words, fold(pair.board?.name));
    return { pair, inBoard, score: inBoard + hits(words, fold(pair.form?.title)) };
  });
  const most = Math.max(0, ...rows.map((row) => row.score));
  if (!most) return [];
  const best = rows.filter((row) => row.score === most);
  const named = rows.filter((row) => row.inBoard);
  const boards = new Set(named.map((row) => idText(row.pair.board?._id)));
  // 보드 이름에 든 낱말로 보드가 하나로 정해지고, 다른 보드의 양식이 더 가깝지 않을 때만 그 보드로 본다.
  const one = boards.size === 1 && best.every((row) => boards.has(idText(row.pair.board?._id)));
  return (one ? named : best).slice(0, NEAR_MOST).map((row) => row.pair);
};

/** 못 찾았다는 말(missed)에 가까운 이름을 붙인다. 없으면 그대로. */
export const withNear = (missed, near, clip) => {
  if (!near.length) return missed;
  const names = near.map((pair) => `「${clip(pair.form?.title, 60)}」(${clip(pair.board?.name, 40)})`).join(", ");
  const text = `${missed.error} 이름이 가까운 활동: ${names}. 교사가 말한 것이 이 가운데 있으면 그 이름이나 괄호 안의 보드 이름 그대로 다시 찾고(보드 이름이면 그 보드의 활동이 모두 나옵니다), 없으면 찾지 못했다고 말하세요.`;
  return { ...missed, summary: text, error: text };
};
