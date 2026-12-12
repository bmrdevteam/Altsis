/**
 * 이름이 여럿 맞을 때 모델에게 주는 후보 문장(#796).
 * ask_user 보기는 6개까지라, 후보가 그보다 많으면 몇 명만 버튼으로 내면 나머지를 고를 길이 없다.
 * 그래서 후보를 (많아도 30명까지) 다 적고, 6명이 넘으면 버튼 대신 정확한 이름을 적어 달라고 묻게 한다.
 */

export const ASK_BUTTON_LIMIT = 6;
export const CANDIDATE_LIST_LIMIT = 30;

/**
 * @param {string} query 사용자가 말한 이름
 * @param {string[]} labels 후보마다 보일 말(이름(학년) 등)
 * @param {{ who?: string, ask?: string, more?: boolean }} [opts]
 *   who: "학생"처럼 후보를 이르는 말, ask: 6명 이하일 때 할 일, more: 찾다가 끊어 후보가 labels보다 더 있음
 */
/**
 * 후보가 버튼 수보다 많을 때 되묻기 카드가 쓸 사실. 도구 결과의 candidatePool로 돌려주면 registry가 이 턴 사실로 옮기고,
 * ask_user가 보기 위에 "후보 N명 중 M명만 보기로 보임"을 붙이고 직접 입력을 연다(#796 재검증: 모델이 지침을 어기고
 * 6명만 버튼으로 냈다. 지침 대신 카드가 사실을 갖게 한다). 버튼으로 다 고를 수 있으면 undefined.
 * @returns {{ query: string, total: number, more: boolean }|undefined}
 */
export const candidatePool = (query, labels, { more = false } = {}) => {
  const total = new Set((labels || []).filter(Boolean)).size;
  if (total <= ASK_BUTTON_LIMIT && !more) return undefined;
  return { query: String(query || ""), total, more: more === true };
};

export const ambiguousCandidates = (query, labels, { who = "학생", ask = "누구인지 사용자에게 물으세요.", more = false } = {}) => {
  const list = [...new Set(labels.filter(Boolean))];
  const shown = list.slice(0, CANDIDATE_LIST_LIMIT);
  const rest = list.length - shown.length;
  const tail = rest > 0 ? ` 외 ${rest}명` : more ? " 외 더 있음" : "";
  const count = more ? `${list.length}명이 넘습니다` : `${list.length}명입니다`;
  const next =
    list.length > ASK_BUTTON_LIMIT || more
      ? `후보가 ${ASK_BUTTON_LIMIT}명보다 많아 보기 버튼으로는 다 고를 수 없습니다. 일부만 버튼으로 내지 말고, 후보 수를 알린 뒤 정확한 이름(번호·학년까지)을 적어 달라고 물으세요.`
      : ask;
  return `「${query}」에 맞는 ${who}이 ${count}: ${shown.join(", ")}${tail}. ${next}`; // 조사 고정: who는 「학생」「사람」처럼 받침 있는 말만
};
