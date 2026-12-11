/**
 * 검색어를 낱말 줄기로 나누고, 자료 묶음 안에서 낱말마다 무게(드문 낱말일수록 큼)를 매긴다.
 * No domain imports.
 *
 * 2026-12-11 실측: "강의계획서 초안을 AI로 빨리 쓰려면"에서 어디에나 나오는 "초안·AI"가
 * 주제 낱말 "강의계획서"와 같은 무게로 세어져, 강의계획서 단계 안내보다 Alter 소개(초안·AI가 많음)가
 * 먼저 골렸다. 낱말 수를 세는 곳마다 같은 줄기와 같은 무게를 쓰게 한 곳에 둔다.
 */

const HANGUL_WORD_RE = /^[가-힣]+$/;
const QUERY_STOPWORDS = new Set([
  "어디서",
  "어떻게",
  "뭐",
  "뭐고",
  "무엇",
  "어디",
  "왜",
  "언제",
  "누구",
  "무슨",
  "어떤",
]);
// Longest first so "에서" wins over "에" and "으로" over "로".
const TRAILING_ENDINGS = [
  "하나요",
  "에서",
  "으로",
  "은",
  "는",
  "이",
  "가",
  "을",
  "를",
  "에",
  "의",
  "도",
  "해",
  "할",
  "로",
  "고",
];

/** 조사·어미를 뗀 낱말. "강의계획서를"→"강의계획서", "어디서"→"어디". */
const stripEndings = (token) => {
  let stem = token;
  let guard = 0;
  while (stem.length >= 2 && guard < 4) {
    const ending = TRAILING_ENDINGS.find(
      (suffix) =>
        stem.endsWith(suffix) &&
        (stem.length - suffix.length >= 2 || QUERY_STOPWORDS.has(stem.slice(0, -suffix.length)))
    );
    if (!ending) break;
    stem = stem.slice(0, -ending.length);
    guard += 1;
  }
  return stem;
};

/**
 * 검색어 → 낱말마다 { full, short }. full은 조사를 뗀 낱말, short는 세 글자 이상 한글이면 앞 두 글자
 * (떼지 못한 어미 대비). 물음말은 뺀다.
 * @returns {Array<{ full: string, short: string }>}
 */
export const searchWords = (query) => {
  const raw = String(query || "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2);
  const out = [];
  const seen = new Set();
  for (const token of raw) {
    if (QUERY_STOPWORDS.has(token)) continue;
    const full = stripEndings(token);
    if (!full || full.length < 2 || QUERY_STOPWORDS.has(full)) continue;
    const short = full.length >= 3 && HANGUL_WORD_RE.test(full) ? full.slice(0, 2) : full;
    if (seen.has(full)) continue;
    seen.add(full);
    out.push({ full, short });
  }
  return out;
};

/** 검색어 → 짧은 줄기 목록(자료 없이 셀 때). */
export const searchStems = (query) => [...new Set(searchWords(query).map((word) => word.short))];

/**
 * 낱말마다 자료에 실제로 쓰인 가장 긴 꼴을 고르고 무게를 매긴다.
 * "시간표"가 자료에 있으면 "시간"이 아니라 "시간표"로 센다(2026-12-11: "시간"으로 세어 시간표 안내를 못 찾음).
 * 무게는 1 + ln(전체 묶음 수 / 그 꼴이 나온 묶음 수): 어디에나 나오는 낱말("초안")보다 드문 낱말이 크다.
 * @param {string} query
 * @param {string[]} texts 무게를 잴 자료 묶음(절 단위 등)
 * @returns {Map<string, number>} 센 꼴 → 무게
 */
export const termWeights = (query, texts) => {
  const docs = (texts || []).map((text) => String(text || "").toLowerCase());
  const total = Math.max(1, docs.length);
  const df = (form) => docs.reduce((n, text) => n + (text.includes(form) ? 1 : 0), 0);
  const weights = new Map();
  for (const { full, short } of searchWords(query)) {
    const fullCount = df(full);
    const form = fullCount > 0 || full === short ? full : short;
    const count = form === full ? fullCount : df(short);
    if (!weights.has(form)) weights.set(form, 1 + Math.log(total / Math.max(1, count)));
  }
  return weights;
};

/** 무게가 없으면 1. */
export const weightOf = (weights, stem) => (weights && weights.get(stem)) || 1;
