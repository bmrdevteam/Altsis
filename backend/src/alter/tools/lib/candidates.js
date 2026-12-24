/**
 * 이름이 여럿 맞을 때 모델에게 주는 후보 문장(#796).
 * ask_user 보기는 6개까지라, 후보가 그보다 많으면 몇 명만 버튼으로 내면 나머지를 고를 길이 없다.
 * 그래서 후보를 (많아도 30명까지) 다 적고, 6명이 넘으면 버튼 대신 정확한 이름을 적어 달라고 묻게 한다.
 */
import { shownAs } from "../../core/sayLine.js";

export const ASK_BUTTON_LIMIT = 6;
export const CANDIDATE_LIST_LIMIT = 30;

/**
 * @param {string} query 사용자가 말한 이름
 * @param {string[]} labels 후보마다 보일 말(이름(학년) 등)
 * @param {{ who?: string, ask?: string, more?: boolean }} [opts]
 *   who: "학생"처럼 후보를 이르는 말, ask: 6명 이하일 때 할 일, more: 찾다가 끊어 후보가 labels보다 더 있음
 */
/**
 * 이름이 여럿 맞았다는 이 턴 사실. 도구 결과의 candidatePool로 돌려주면 registry가 이 턴 사실로 옮긴다.
 * - ask_user는 보기보다 후보가 많을 때 "후보 N명 중 M명만 보기로 보임"을 붙이고 직접 입력을 연다(#796 1차).
 * - 모델이 카드 없이 글로만 되묻고 끝내면 후처리(candidate-card)가 이 보기로 되묻기 카드를 만든다(#796 그록 재검증:
 *   "20명 있어 정확한 이름을 알려 주세요"만 오고 카드가 없었다). 그래서 후보가 둘만 맞아도 남긴다.
 * options: 버튼에 쓸 보기(앞 6개). 주지 않으면 labels 앞 6개.
 * @returns {{ query: string, total: number, more: boolean, options: {label: string, description?: string}[] }|undefined}
 */
export const candidatePool = (query, labels, { more = false, options } = {}) => {
  const unique = [...new Set((labels || []).filter(Boolean))];
  const total = unique.length;
  if (total < 2 && !more) return undefined;
  const picks = (Array.isArray(options) && options.length ? options : unique.map((label) => ({ label })))
    .filter((item) => item?.label)
    .slice(0, ASK_BUTTON_LIMIT);
  return { query: String(query || ""), total, more: more === true, options: picks };
};

export const ambiguousCandidates = (query, labels, { who = "학생", ask = "누구인지 사용자에게 물으세요.", more = false } = {}) => {
  const list = [...new Set(labels.filter(Boolean))];
  const shown = list.slice(0, CANDIDATE_LIST_LIMIT);
  const rest = list.length - shown.length;
  const tail = rest > 0 ? ` 외 ${rest}명` : more ? " 외 더 있음" : "";
  const count = more ? `${list.length}명이 넘습니다` : `${list.length}명입니다`;
  const next =
    list.length > ASK_BUTTON_LIMIT || more
      ? `후보가 ${ASK_BUTTON_LIMIT}명보다 많습니다. 가장 가까운 ${ASK_BUTTON_LIMIT}명을 ask_user 보기로 내어 물으세요. 카드가 후보 수를 알리고 직접 입력 칸을 엽니다. 글로만 되묻고 끝내지 마세요.`
      : ask;
  return `「${query}」에 맞는 ${who}이 ${count}: ${shown.join(", ")}${tail}. ${next}`; // 조사 고정: who는 「학생」「사람」처럼 받침 있는 말만
};

const cleanLine = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);

/**
 * 이 턴 도구가 남긴 후보 수(candidatePool)가 보기보다 많으면 보기 위에 붙일 줄. 아니면 "".
 * 보기 버튼 6개만 보여 몇 명 중 몇 명인지 알 수 없었다(#796 재검증: 홍길동 17명에 버튼 6개).
 */
export const candidatePoolLine = (pool, optionCount) => {
  const total = Number(pool?.total) || 0;
  if (!pool || (total <= optionCount && !pool.more)) return "";
  const who = pool.query ? `「${cleanLine(pool.query, 30)}」 후보` : "후보";
  const count = pool.more ? `${total}명이 넘어` : `${total}명이라`;
  // 글은 그대로이고 종류만 기억해 둔다(카드를 만드는 쪽이 saidOf로 찾아 사실 줄 칸에 싣는다).
  return shownAs(`${who}가 ${count} ${optionCount}명만 보기로 보입니다. 다른 사람은 이름과 번호를 직접 입력해 주세요.`, `read.ask.poolCut${pool.more ? "More" : ""}${pool.query ? "Of" : ""}`, { total, n: optionCount, ...(pool.query ? { query: cleanLine(pool.query, 30) } : {}) }); // 조사 고정: 「후보」 뒤
};

