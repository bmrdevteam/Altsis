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
// 이름씨 뒤에 오는 할 일 꼴("끄기", "켜기", "바꾸기"): 한두 글자 줄기 + "기".
const ACTION_NOUN_RE = /^[가-힣]{1,2}기$/;
// 서술어 꼴("써요", "끄는", "알려", "있어"): 어미를 떼고도 남은 말. 기능 이름이 아니라 주제가 될 수 없다.
const PREDICATE_SHAPE_RE = /(어요|아요|해요|써요|세요|줘|는|려|있어|없어)$/;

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
]);
// "한꺼번에 넣기"의 한꺼번에는 꾸밈이 아니라 일괄 입력 기능을 가리킨다. 안내는 그 기능을 "일괄"로 쓴다.
const BULK_WORDS = new Set(["한번에", "한꺼번에", "일괄로", "일괄적으로", "통째로"]);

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
    if (BULK_WORDS.has(token)) {
      if (!seen.has("일괄")) {
        seen.add("일괄");
        out.push({ full: "일괄", short: "일괄" });
      }
      continue;
    }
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
 * 한글 겹낱말을 자료에 있는 조각으로 나눈다. 앞에서부터 자료에 나오는 가장 긴 조각(두 글자 이상)을 잡고,
 * 맞는 조각이 없으면 한 글자 건너뛴다. 세 글자 미만이거나 한글이 아니면 나누지 않는다.
 * @param {string} word
 * @param {(form: string) => number} df 자료에서 그 꼴이 나온 묶음 수
 * @returns {string[]}
 */
export const compoundParts = (word, df) => {
  const text = String(word || "");
  if (text.length < 3 || !/^[가-힣]+$/.test(text)) return [];
  const parts = [];
  let i = 0;
  while (i < text.length - 1) {
    let j = text.length;
    for (; j >= i + 2; j -= 1) if (df(text.slice(i, j)) > 0) break;
    if (j >= i + 2) {
      parts.push(text.slice(i, j));
      i = j;
    } else i += 1;
  }
  if (parts.length === 1 && parts[0] === text) return [];
  // 조각이 낱말의 대부분을 덮을 때만 낱말 대신 쓴다. 꼬리 한 조각만 맞는 것은 다른 뜻이다
  // (2026-12-11 5차 측정: "현장체험학습"이 "학습"만 남아 "…학습 계획 수립" 양식을 골랐다).
  const covered = parts.reduce((n, p) => n + p.length, 0);
  return covered * 3 >= text.length * 2 ? parts : [];
};

/**
 * 한 글자 낱말로 시작하는 기능 이름(「웹 검색」, 「내 활동」). 한 글자는 searchWords가 버려 「검색」만 남고, 「웹 검색 어떻게 켜?」에
 * 드라이브의 파일 검색 안내가 왔다(#3223 98·99묶음, 5/5). 자료의 제목 줄에 그 두 낱말이 붙어 나올 때만 이름으로 친다.
 * @returns {string[]}
 */
const shortHeadNames = (query, docs) => {
  const words = String(query || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const heads = docs.flatMap((text) => text.split("\n").filter((line) => line.startsWith("#")));
  return words
    .map((word, i) => (word.length === 1 && words[i + 1]?.length > 1 ? `${word} ${stripEndings(words[i + 1])}` : ""))
    .filter((name) => name && heads.some((line) => line.includes(name)));
};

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
  const words = searchWords(query);
  // 주제로 삼지 않을 꼴과 자료에 아예 없는 낱말. 무게 표와 따로 둔다(무게 표는 점수 계산에 쓰인다).
  const actions = new Set();
  const missing = [];
  let plain = false;
  const add = (form, count) => {
    if (count <= 0 || weights.has(form)) return;
    weights.set(form, plain || GENERIC_TERMS.has(form) ? 1 : 1 + Math.log(total / count));
    if (plain) actions.add(form);
  };
  for (const name of shortHeadNames(query, docs)) add(name, df(name));
  words.forEach(({ full, short }, index) => {
    // "알림 끄기", "시간표 바꾸기"처럼 이름씨 뒤 마지막 "~기"는 할 일이지 기능 이름이 아니다. 드물어서 무게가 커도
    // 주제로 잡으면 그 말이 든 다른 안내("토큰 끄기")를 고른다(2026-12-11: 알림 끄기 → 외부 AI 연결 안내).
    // 할 일 말은 흔한 말처럼 무게 1로 센다. 드물다고 무겁게 세면 그 말("바꾸")이 많은 다른 안내가 앞에 온다
    // (2026-12-11: 비밀번호 바꾸기 → 결재 안내).
    plain = index > 0 && index === words.length - 1 && ACTION_NOUN_RE.test(full);
    if (plain) actions.add(full);
    const fullCount = df(full);
    if (fullCount > 0) {
      add(full, fullCount);
      return;
    }
    // 자료에 없는 겹낱말은 자료에 있는 조각으로 나눠 센다("생활기록부" → "생활"·"기록"). 앞 두 글자만 쓰면
    // 그 기능 안내를 못 찾고 다른 안내로 답했다(2026-12-11 4차 측정: 학생 기록 위치). 조각이 없으면 앞 두 글자.
    const parts = compoundParts(full, df);
    if (parts.length) for (const part of parts) add(part, df(part));
    else if (full !== short && df(short) > 0) add(short, df(short));
    else if (!GENERIC_TERMS.has(full) && !actions.has(full) && !PREDICATE_SHAPE_RE.test(full)) missing.push(full);
  });
  // 자료 어디에도 없는 낱말은 셀 것이 없으니 무게 표에 들어가지 않는다(무게가 가장 커 보이는 착시를 막는다).
  // 대신 missing에 남긴다: "다크 모드"의 "다크"처럼 안내가 다루지 않는 기능 이름이면 남은 "모드"로 엉뚱한
  // 안내를 그 기능 안내로 치지 않게 topicTerms가 쓴다.
  Object.defineProperty(weights, "actions", { value: actions });
  Object.defineProperty(weights, "missing", { value: missing });
  return weights;
};

/**
 * 주제 낱말: 방법·위치 같은 말을 빼고, 무게가 가장 큰 낱말의 3/4 이상인 낱말. headings(안내 제목·소제목 글)를 주면
 * 그 안에 나오는 낱말 가운데서 고른다. "내 성적 보기"에서 "보기"처럼 흔한 말이
 * 제목에 있다고 그 기능을 다룬 안내로 치지 않게 한다.
 * @param {Map<string, number>} weights
 * @returns {string[]}
 */
export const topicTerms = (weights, headings = "") => {
  const all = [...(weights || new Map())];
  // 안내 어디에도 없는 낱말이 있으면 그것이 묻는 기능이다. 그 말이 든 안내가 없으니 어떤 안내도 그 기능을
  // 다룬 안내가 아니다("다크 모드" → 일정 안내의 "모드"를 근거로 삼지 않는다).
  if (weights?.missing?.length) return [...weights.missing];
  const actions = weights?.actions || new Set();
  let specific = all.filter(([term]) => !GENERIC_TERMS.has(term) && !actions.has(term) && !PREDICATE_SHAPE_RE.test(term));
  // 기능 이름은 안내의 제목·소제목에 있다. 제목 말이 아닌 낱말("쓰는", "바꾸", "생활")은 드물어 무게가 커도
  // 주제가 아니다(2026-12-11: "강의계획서 쓰는 법"의 주제를 "쓰는"으로 잡아 수업 관리 안내를 언급으로만 봄).
  const heads = String(headings || "").toLowerCase();
  if (heads) {
    // 묻는 낱말 둘 이상이 한 제목에 함께 있으면 그 제목의 낱말이 주제다(#2618: 「개인 알림 설정 메뉴 경로」에서
    // 드문 「경로」만 주제로 잡아, 「알림 설정」 안내를 지나가는 언급으로 보고 위치를 모른다고 답했다).
    const together = heads.split("\n").reduce((best, line) => {
      const inLine = specific.filter(([term]) => line.includes(term));
      return inLine.length > best.length ? inLine : best;
    }, []);
    if (together.length >= 2) return together.map(([term]) => term);
    const named = specific.filter(([term]) => heads.includes(term));
    if (named.length) specific = named;
  }
  const entries = specific.length ? specific : all;
  if (!entries.length) return [];
  const top = Math.max(...entries.map(([, weight]) => weight));
  return entries.filter(([, weight]) => weight >= top * 0.75).map(([term]) => term);
};

/**
 * 묻는 말의 기능 이름 낱말을 묻는 차례대로(흔한 말·할 일 말·서술어 꼴 뺌). "다크 모드"처럼 두 낱말 이상이
 * 한 줄에 함께 나오면 그 절은 소제목이 달라도("테마") 그 기능을 다룬다.
 * @param {Map<string, number>} weights termWeights 결과
 * @returns {string[]}
 */
export const phraseTerms = (weights) => {
  const actions = weights?.actions || new Set();
  return [...(weights || new Map()).keys()].filter(
    (term) => !GENERIC_TERMS.has(term) && !actions.has(term) && !PREDICATE_SHAPE_RE.test(term)
  );
};

/** 무게가 없으면 1. */
export const weightOf = (weights, stem) => (weights && weights.get(stem)) || 1;
