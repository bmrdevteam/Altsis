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
// 무엇을 할지가 아니라 어떻게·어디서를 묻는 말. 드물어서 무게가 커 보여도 주제가 아니다
// ("보드 문서 올리기"의 주제는 "올리기"가 아니라 보드·문서).
const GENERIC_TERMS = new Set([
  "방법",
  "위치",
  "확인",
  "작성",
  "사용",
  "사용법",
  "기능",
  "메뉴",
  "화면",
  "페이지",
  "설명",
  "안내",
  "내용",
  "관련",
  "하는",
  "하기",
  "보기",
  "받기",
  "쓰기",
  "열기",
  "찾기",
  "넣기",
  "올리기",
  "만들기",
  "보내기",
  "바꾸기",
  "지우기",
  "고치기",
  "고르기",
  "옮기기",
  "읽기",
]);

// Longest first so "에서" wins over "에" and "으로" over "로".
const TRAILING_ENDINGS = [
  "하나요",
  "하려면",
  "하는",
  "하기",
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

// 서술어 어미. 남은 줄기가 하/되로 끝나면 그것도 떼어 이름씨만 남긴다("제출하려면"→"제출").
// 이름씨가 남지 않으면("쓰려면", "만들면") 낱말을 버린다. 2026-12-11 실측: "쓰려면"이 자료에 드물어
// 가장 무거운 주제 낱말이 되었고, 그 말이 소제목에 없어서 강의계획서 안내를 "이 기능을 다룬 안내 없음"으로 판정했다.
const PREDICATE_ENDINGS = [
  "했는데",
  "합니다",
  "하려면",
  "하려고",
  "려면",
  "려고",
  "으면",
  "하면",
  "되면",
  "시면",
  "다면",
  "라면",
  "이면",
  "나요",
  "까요",
  "어요",
  "아요",
  "세요",
  "는데",
  "니까",
  "도록",
  "어서",
  "아서",
  "해서",
  "해요",
  "해야",
  "했어",
  "할까",
  "될까",
];
// 어찌씨는 어떻게 할지를 꾸밀 뿐 기능을 가리키지 않는다.
const ADVERBS = new Set([
  "빨리",
  "빠르게",
  "미리",
  "바로",
  "쉽게",
  "간단히",
  "자세히",
  "제대로",
  "같이",
  "함께",
  "다시",
  "먼저",
  "직접",
  "자동으로",
  "한번에",
  "한꺼번에",
]);

/** 서술어면 이름씨 줄기, 이름씨가 없으면 "", 서술어가 아니면 null. */
const predicateStem = (token) => {
  const ending = PREDICATE_ENDINGS.find((suffix) => token.endsWith(suffix) && token.length > suffix.length);
  if (!ending) return null;
  const stem = token.slice(0, -ending.length).replace(/(하|되|시키)$/u, "");
  return stem.length >= 2 && HANGUL_WORD_RE.test(stem) ? stem : "";
};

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
    if (QUERY_STOPWORDS.has(token) || ADVERBS.has(token)) continue;
    const predicate = HANGUL_WORD_RE.test(token) ? predicateStem(token) : null;
    if (predicate === "") continue;
    const full = predicate ?? stripEndings(token);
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
 * @returns {Map<string, number>} 센 꼴 → 무게. 자료에 없는 낱말은 들어가지 않는다.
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
    // 자료 어디에도 없는 낱말은 셀 것이 없으니 뺀다(무게가 가장 커 보이는 착시를 막는다).
    if (count > 0 && !weights.has(form)) {
      weights.set(form, GENERIC_TERMS.has(form) ? 1 : 1 + Math.log(total / count));
    }
  }
  return weights;
};

/**
 * 주제 낱말: 방법·위치 같은 말을 빼고, 무게가 가장 큰 낱말의 3/4 이상인 낱말. "내 성적 보기"에서 "보기"처럼 흔한 말이
 * 제목에 있다고 그 기능을 다룬 안내로 치지 않게 한다.
 * @param {Map<string, number>} weights
 * @returns {string[]}
 */
export const topicTerms = (weights) => {
  const all = [...(weights || new Map())];
  const specific = all.filter(([term]) => !GENERIC_TERMS.has(term));
  const entries = specific.length ? specific : all;
  if (!entries.length) return [];
  const top = Math.max(...entries.map(([, weight]) => weight));
  return entries.filter(([, weight]) => weight >= top * 0.75).map(([term]) => term);
};

/** 무게가 없으면 1. */
export const weightOf = (weights, stem) => (weights && weights.get(stem)) || 1;
