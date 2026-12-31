/**
 * 학교 AI 라이브러리 검색의 공통 부분(낱말 뽑기, 순위, 발췌).
 *
 * 학점 규정(lookup_credit_rules)과 학교 자료(search_school_library)가 같은 자료를 따로 찾았고,
 * 학점 규정 쪽은 본문 앞 400자만 잘라 보냈다. 2026-12-11 측정에서 규정 12건을 받고도
 * 졸업 학점이 든 부분이 발췌에 없어 "찾을 수 없다"고만 답했다. 검색 방식을 하나로 모으고,
 * 발췌는 본문 앞이 아니라 검색어가 모여 있는 곳을 보여 준다.
 */

import { clip } from "./compact.js";

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 검색어를 띄어쓰기와 상관없이 찾는 정규식 글. 「교외체험학습」으로 찾아도 「교외 체험학습」이 걸린다. */
const looseSource = (token) => [...String(token)].map(escapeRegex).join("\\s*");

const PARTICLE = /(은|는|이|가|을|를|의|에|에서|으로|로|과|와|도|만|까지)$/u;
// "졸업하려면"→"졸업", "필요해"→"필요". 말 끝을 떼어야 본문 낱말과 맞는다.
const ENDING =
  /(하려면|하려고|하면|해야|해요|해서|합니까|합니다|해|하는|하나요|되려면|되면|되나요|려면|이면|인가요|인가|나요|까요|어요|에요|예요)$/u;

/** 조사·말 끝을 떼고 두 글자 이상 낱말만 검색어로 쓴다(중복 없이 최대 6개). */
export const libraryQueryTokens = (query) => {
  const out = [];
  for (const raw of String(query || "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/)) {
    const token = raw.replace(ENDING, "").replace(PARTICLE, "");
    if (token.length >= 2 && !out.includes(token)) out.push(token);
  }
  return out.slice(0, 6);
};

/** 낱말이 제목·본문에 많이 들어간 자료를 앞에 둔다. */
export const libraryScore = (item, tokens) =>
  tokens.reduce((sum, token) => {
    const re = new RegExp(looseSource(token), "gi");
    const inTitle = (String(item?.title || "").match(re) || []).length;
    const inBody = (String(item?.content || "").match(re) || []).length;
    return sum + inTitle * 3 + Math.min(inBody, 5);
  }, 0);

/**
 * 검색어가 가장 많이 모여 있는 곳(서로 다른 낱말 수 기준) 몇 군데를 잘라 붙인다.
 * 낱말이 하나도 없으면 본문 앞부분.
 */
export const libraryExcerpt = (content, tokens, { chars = 1200, windows = 3 } = {}) => {
  const text = String(content || "");
  if (!text.trim()) return undefined;
  const lower = text.toLowerCase();
  const hits = [];
  for (const token of tokens) {
    const needle = token.toLowerCase();
    for (let at = lower.indexOf(needle); at >= 0 && hits.length < 400; at = lower.indexOf(needle, at + 1)) {
      hits.push({ at, token: needle });
    }
  }
  if (!hits.length) return clip(text, chars);
  const span = Math.max(120, Math.floor(chars / windows));
  const half = Math.floor(span / 2);
  const ranked = hits
    .map(({ at }) => {
      const near = new Set(hits.filter((h) => Math.abs(h.at - at) <= half).map((h) => h.token));
      return { at, near: near.size };
    })
    .sort((a, b) => b.near - a.near || a.at - b.at);
  const chosen = [];
  for (const { at } of ranked) {
    if (chosen.length >= windows) break;
    if (chosen.some((c) => Math.abs(c - at) < span)) continue;
    chosen.push(at);
  }
  chosen.sort((a, b) => a - b);
  const parts = chosen.map((at) => {
    const start = Math.max(0, at - half);
    const end = Math.min(text.length, at + half);
    return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
  });
  return clip(parts.join(" "), chars);
};

/** 화면과 같은 공개 범위 필터에 검색어 조건을 더한다. */
export const libraryFilter = (baseFilter, tokens) => {
  const filter = { ...baseFilter };
  if (tokens.length) {
    filter.$and = [
      ...(Array.isArray(baseFilter?.$and) ? baseFilter.$and : []),
      {
        $or: tokens.flatMap((token) => [
          { title: { $regex: looseSource(token), $options: "i" } },
          { content: { $regex: looseSource(token), $options: "i" } },
        ]),
      },
    ];
  }
  return filter;
};

const countIn = (text, token) => (String(text || "").match(new RegExp(looseSource(token), "gi")) || []).length;

/** 검색어 n개 가운데 자료에 꼭 들어 있어야 할 수: 둘까지는 모두, 셋부터는 60%. */
export const neededTokens = (n) => (n <= 2 ? n : Math.ceil(n * 0.6));

/**
 * 질문과 맞는 자료인가. DB에서는 낱말 하나만 맞아도 가져오므로(libraryFilter의 $or) 여기서 거른다.
 * 2026-12-19 커넥터 실측: 「졸업 요건」에 「요건」이 없는 공문서 작성 매뉴얼이 「졸업장」 한 번으로 나왔다.
 * - 서로 다른 검색어가 neededTokens만큼 들어 있어야 한다.
 * - 다만 제목의 낱말 절반 넘게(둘 이상)가 검색어에 있으면 그 자료를 찾는 것이다. 「교외 체험학습 승인 기준 기말고사 규정」처럼 자세히 찾을수록
 *   없는 낱말이 늘어 「교외 체험학습 운영 규정」이 빠졌다(2026-12-31).
 * - 검색어가 하나면 제목에 있거나 본문에 두 번 이상 있어야 한다(지나가는 한 번은 그 자료의 주제가 아니다).
 */
const titleAsked = (title, tokens) => {
  const words = libraryQueryTokens(title);
  const asked = words.filter((word) => tokens.some((token) => word.includes(token) || token.includes(word))).length;
  return asked >= 2 && asked * 2 > words.length;
};
export const libraryRelevant = (item, tokens) => {
  if (!tokens.length || titleAsked(item?.title, tokens)) return true;
  const found = tokens.filter((token) => countIn(item?.title, token) + countIn(item?.content, token) > 0);
  if (found.length < neededTokens(tokens.length)) return false;
  if (tokens.length > 1) return true;
  return countIn(item?.title, tokens[0]) > 0 || countIn(item?.content, tokens[0]) >= 2;
};

/**
 * 읽어 온 자료 가운데 질문과 맞는 것(libraryRelevant, 또는 도구가 준 relevant)만 순위대로 골라 제목·발췌로 만든다.
 * keep이면 원래 자료(item)를 함께 돌려준다(도구가 발췌 밖의 내용을 더 뽑을 때).
 */
export const rankLibraryHits = (items, tokens, { limit = 6, chars = 1200, keep = false, relevant } = {}) =>
  (items || [])
    .filter((item) => (relevant ? relevant(item) : libraryRelevant(item, tokens)))
    .map((item) => ({ item, score: libraryScore(item, tokens) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => ({
      title: clip(item.title, 80),
      excerpt: libraryExcerpt(item.content, tokens, { chars }),
      ...(keep ? { item } : {}),
    }));

/**
 * 맞는 자료가 없을 때 대신 보일, 제목에 검색어가 하나라도 있는 자료. 순위대로 제목과 발췌를 준다.
 * 전에는 이름만 알리고 그 제목으로 다시 찾으라고 했는데, 다시 찾지 않고 「학교 자료에서 찾지 못했다」고 답했다:
 * 「교외 체험학습 승인 기준」으로 찾은 「교외 체험학습 운영 규정」(2026-12-31 비교 측정).
 */
export const nearHits = (items, tokens, { limit = 3, chars = 1200 } = {}) =>
  rankLibraryHits(items, tokens, { limit, chars, relevant: (item) => tokens.some((token) => countIn(item?.title, token) > 0) });

// "6학점", "17 학점", "1.5학점": 규정의 숫자가 든 곳.
const CREDIT_NUMBER = /\d+(?:\.\d+)?\s*학점/;

/**
 * 본문에서 학점 숫자가 든 줄·문장을 모은다. 검색어와 상관없이 같은 줄이 나온다.
 * 발췌는 모델이 고른 검색어가 모인 곳이라, 검색어가 "졸업 학점"이냐 "졸업 요건"이냐에 따라
 * 규정 숫자가 들어가기도 빠지기도 했다(2026-12-11 5·6차 측정: 필수 6·선택 17학점이 실행마다 나왔다 빠짐).
 * @returns {string[]|undefined}
 */
export const creditRuleLines = (content, { max = 10, chars = 220 } = {}) => {
  const out = [];
  for (const piece of String(content || "").split(/\n+|(?<=[.!?。])\s+|(?<=다\.)\s*/)) {
    const line = piece.replace(/\s+/g, " ").trim();
    if (!CREDIT_NUMBER.test(line)) continue;
    const short = clip(line, chars);
    if (short && !out.includes(short)) out.push(short);
    if (out.length >= max) break;
  }
  return out.length ? out : undefined;
};
