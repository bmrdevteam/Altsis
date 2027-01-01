/**
 * Alter chat: 공식 안내 문서 인메모리 검색
 */
import * as guideBundle from "../data/guideDocs.generated.js";
import { chunkText, buildSearchQuery } from "./aiLibraryChunks.js";
import { PROMPT_LIMITS, truncateText } from "./aiPromptPolicy.js";
import { termWeights, weightOf } from "../alter/core/searchTerms.js";

const TITLE_RE = /^#\s+(.+)$/m;

/**
 * @param {string} markdown
 * @param {string} [fallback]
 * @returns {string}
 */
export const titleFromGuideMarkdown = (markdown, fallback = "Altsis 안내") => {
  const m = TITLE_RE.exec(String(markdown || ""));
  if (!m) return fallback;
  const title = m[1].replace(/⚪/g, "").replace(/\s+/g, " ").trim();
  return title || fallback;
};

/** 한국어 메뉴·기능어 → 문서 키 가산 */
const KEY_HINTS = [
  { re: /문서\s*(메뉴|함|페이지|화면)|출력\s*양식|미리보기|인쇄/, keys: ["user-guide/docs.md"] },
  { re: /보드|할\s*일|양식|홈페이지|웹사이트|사이트\s*게시/, keys: ["user-guide/boards.md", "user-guide/forms.md"] },
  { re: /결재|회람|승인\s*(요청|결과|선|보기)/, keys: ["user-guide/approval.md"] },
  { re: /기록|행동특성|생기부/, keys: ["user-guide/archive.md"] },
  { re: /평가|멘토/, keys: ["user-guide/evaluation.md"] },
  { re: /일정|캘린더/, keys: ["user-guide/calendar.md"] },
  { re: /목표/, keys: ["user-guide/goals.md"] },
  { re: /수업|강의계획|수강|개설/, keys: ["user-guide/courses.md"] },
  { re: /채팅|Alter|알터|DM/, keys: ["user-guide/chat.md", "user-guide/alter.md"] },
  { re: /알림|푸시|이메일\s*알림/, keys: ["user-guide/notifications.md"] },
  { re: /설정|테마/, keys: ["user-guide/settings.md"] },
  { re: /학기|시즌|쿼터/, keys: ["admin-guide/season-management.md"] },
  { re: /양식\s*관리|(평가|기록|출력|시간표|계획서)\s*양식/, keys: ["admin-guide/form-management.md"] },
  { re: /아카데미/, keys: ["admin-guide/academy-management.md"] },
  { re: /사용자\s*관리|계정/, keys: ["admin-guide/user-management.md"] },
  { re: /권한/, keys: ["admin-guide/permission-settings.md"] },
  { re: /학교\s*관리/, keys: ["admin-guide/school-management.md"] },
  { re: /설치|요구사항|빠른\s*시작/, keys: ["getting-started/README.md"] },
  { re: /Altsis|알트시스|안내/, keys: ["INDEX.md", "user-guide/README.md"] },
];

/** 기능 이름 → 그 기능을 다룬 안내 문서 키(같은 기능을 다른 말로 불러도 찾게 하는 표). */
export const hintedKeys = (query) => {
  const text = String(query || "");
  const keys = [];
  for (const hint of KEY_HINTS) {
    if (hint.re.test(text)) keys.push(...hint.keys);
  }
  return [...new Set(keys)];
};

const SECTION_MAX_CHARS = 3000;
const BOOKS = "getting-started/books.md";
const ADOPTION = "getting-started/adoption.md";

/** 고를 안내 목록에서 빼는 것: 목차와 설치 문서, 같은 내용을 줄인 문서 */
const NOT_IN_MENU = ["INDEX.md", "README.md", "getting-started/", "approval-one-pager"];
/** 시작하기 폴더에 있지만 설치 문서가 아닌 것. 목록에 없어 「소책자 인쇄」와 「도입하면 토큰 얼마나 줘」를 안내에 없다고 답했다(#2847 171·172·178묶음). */
const ALSO_IN_MENU = [BOOKS, ADOPTION];
const inMenu = (key) => ALSO_IN_MENU.includes(key) || !NOT_IN_MENU.some((part) => key.includes(part));
/** 제목만으로 무엇이 있는지 모르는 안내에 붙이는 말. 「졸업 학점」을 물어도 「목표」를 고르지 못했고, 「AI 대화 보관 기간」에는 개인정보 안내를 골랐다. */
const MENU_NOTES = {
  [BOOKS]: "(소책자를 A4로 인쇄해 접는 법)",
  [ADOPTION]: "(신청·비용·플랜마다 주는 토큰 양)",
  "user-guide/goals.md": "(내 수강 학점·평가·할 일 현황)",
  "admin-guide/ai-settings.md": "(AI 기능 켜고 끄기·AI 대화 보관 기간 정하기)",
  "user-guide/alter.md": "(대화 찾기·지우기·보관)",
};
const GUIDE_PIECES = 4;
/** 고른 안내를 읽는 한도(글자). 이 안에 들면 통째로, 넘으면 첫머리와 맞는 조각만 */
const GUIDE_READ_CHARS = 9000;
const PIECE_CHARS = 1200;
const SHELF = 12;
/** 그 가운데 문단까지 보이는 수와 한 곳의 글자 수 */
const SHOWN = 8;
const EXCERPT_CHARS = 320;
const withoutPictures = (raw) => String(raw || "").replace(/^!\[[^\]]*\]\([^)]*\)\n+/gm, "").trim();

/**
 * 조각이 걸친 ## 절 전체를 찾는다. 글자 수로 자른 조각은 "1단계~5단계" 같은 단계 안내를
 * 중간에서 끊어, 4단계만 받은 모델이 어디로 들어가는지(1단계)를 모른 채 답했다(2026-12-11 실측).
 * 찾기는 조각 단위로 해 순위를 그대로 두고, 고른 조각만 그것이 걸친 절 전체로 넓힌다.
 * 걸친 절을 다 합쳐도 너무 길면 가장 많이 겹친 절 하나, 그것도 길면 조각을 그대로 쓴다.
 * @returns {{ text: string, starts: number[] }} starts는 겹침 판단용 절 시작 위치
 */
export const sectionForChunk = (raw, piece) => {
  const doc = String(raw || "").replace(/\r\n/g, "\n").trim();
  const text = String(piece || "");
  const at = doc.indexOf(text.slice(0, 80));
  if (at < 0) return { text, starts: [] };
  const chunkEnd = at + text.length;
  const bounds = [0];
  for (let i = doc.indexOf("\n## "); i >= 0; i = doc.indexOf("\n## ", i + 1)) bounds.push(i + 1);
  const sections = bounds
    .map((start, n) => ({ start, end: n + 1 < bounds.length ? bounds[n + 1] : doc.length }))
    .filter((sec) => sec.start < chunkEnd && sec.end > at);
  if (!sections.length) return { text, starts: [] };
  const whole = doc.slice(sections[0].start, sections[sections.length - 1].end).trim();
  if (whole.length <= SECTION_MAX_CHARS) {
    return { text: whole, starts: sections.map((sec) => sec.start) };
  }
  const overlap = (sec) => Math.min(sec.end, chunkEnd) - Math.max(sec.start, at);
  const best = sections.reduce((a, b) => (overlap(b) > overlap(a) ? b : a));
  const one = doc.slice(best.start, best.end).trim();
  if (one.length <= SECTION_MAX_CHARS) return { text: one, starts: [best.start] };
  return { text, starts: [] };
};

/**
 * 문서마다 한 판만 남긴다(같은 절이 두 언어로 거듭 나오지 않게): 가장 높은 점수가 나온 판, 같으면 답할 언어의 판.
 * rows는 점수순이라 문서마다 처음 만난 줄이 그 문서의 최고점이다.
 */
const oneVariantPerDoc = (rows, locale) => {
  const best = new Map();
  for (const row of rows) {
    const top = best.get(row.key);
    if (!top || (row.score === top.score && row.lang === locale && top.lang !== locale)) best.set(row.key, row);
  }
  return rows.filter((row) => best.get(row.key).lang === row.lang);
};

/**
 * 안내 문서 묶음 하나의 검색. 묶음을 받아 만들기 때문에 시험은 작은 묶음으로 같은 길을 돈다.
 *
 * 언어판: 한국어 턴(locale 없음·"ko")은 한국어 문서만 본다 — 전과 같은 셈이다.
 * 다른 언어 턴은 그 언어판이 있는 문서에 한해 두 판을 함께 찾고(영어 질문은 영어판에, 한국어로 쓴 검색어는 한국어판에 걸린다),
 * 문서마다 더 잘 맞은 판 하나만 준다(같으면 그 언어판). 그 언어판이 없는 문서는 한국어판 그대로다.
 * @param {{ docs?: Record<string, string>, localized?: Record<string, Record<string, string>> }} bundle
 */
export const createGuideSearch = ({ docs = {}, localized = {} } = {}) => {
  /** @type {Record<string, string>} */
  const DOCS = docs || {};
  const hasLocale = (locale) => Boolean(locale && locale !== "ko" && localized?.[locale] && Object.keys(localized[locale]).length);
  /** 이 문서에서 이번 턴이 볼 판들. 답할 언어의 판이 앞이다. */
  const variantsOf = (key, locale) => {
    const own = hasLocale(locale) ? localized[locale][key] : undefined;
    return own ? [{ lang: locale, raw: own }, { lang: "ko", raw: DOCS[key] }] : [{ lang: "ko", raw: DOCS[key] }];
  };
  const cacheKeyOf = (keys, locale) => `${hasLocale(locale) ? locale : "ko"}|${keys.slice().sort().join("|")}`;

  /**
   * @param {string} [auth]
   * @returns {string[]}
   */
  const guideKeysForAuth = (auth, opts = {}) => {
    const keys = Object.keys(DOCS);
    const allow = (prefixes) =>
      keys.filter((k) => prefixes.some((p) => k === p || k.startsWith(p)));
    if (auth === "owner") {
      return allow(["INDEX.md", "user-guide/", "admin-guide/", "getting-started/"]);
    }
    if (auth === "admin" || opts.isSchoolManager === true) {
      return allow(["INDEX.md", "user-guide/", "admin-guide/", BOOKS, ADOPTION]); // 소책자·도입 안내는 관리자가 쓴다(#3223 162묶음)
    }
    return allow(["INDEX.md", "user-guide/"]);
  };

  /** @type {Map<string, Array<{ key: string, title: string, index: number, text: string, section: { text: string, starts: number[] } }>>} */
  const corpusCache = new Map();

  const corpusForKeys = (keys, locale) => {
    const cacheKey = cacheKeyOf(keys, locale);
    const cached = corpusCache.get(cacheKey);
    if (cached) return cached;
    const chunks = [];
    for (const key of keys) {
      for (const { lang, raw } of variantsOf(key, locale)) {
        if (!raw) continue;
        const title = titleFromGuideMarkdown(raw, key);
        const pieces = chunkText(raw);
        pieces.forEach((text, index) => {
          chunks.push({ key, lang, title, index, text, section: sectionForChunk(raw, text) });
        });
      }
    }
    corpusCache.set(cacheKey, chunks);
    return chunks;
  };

  const tokenScore = (haystack, tokens, weights) => {
    if (!tokens.length) return 0;
    const lower = String(haystack || "").toLowerCase();
    let n = 0;
    for (const t of tokens) {
      if (lower.includes(t)) n += weightOf(weights, t);
    }
    return n;
  };

  /** 조각 안의 제목 줄만 모은 글 */
  const headingsOf = (text) => (String(text || "").match(/^#{1,6}\s+.+$/gm) || []).join("\n");

  /** @type {Map<string, string[]>} 권한별 안내 문서의 ## 절 목록(낱말 무게용) */
  const sectionCache = new Map();

  const sectionsForKeys = (keys, locale) => {
    const cacheKey = cacheKeyOf(keys, locale);
    const cached = sectionCache.get(cacheKey);
    if (cached) return cached;
    const sections = [];
    for (const key of keys) {
      for (const { raw } of variantsOf(key, locale)) {
        if (!raw) continue;
        for (const part of String(raw).split(/\n(?=## )/)) if (part.trim()) sections.push(part);
      }
    }
    sectionCache.set(cacheKey, sections);
    return sections;
  };

  /**
   * 검색어 낱말마다 무게. 볼 수 있는 안내 문서의 절 가운데 그 낱말이 드물수록 크다.
   * 찾기와 발췌 고르기가 같은 무게를 쓰게 내보낸다.
   * @returns {Map<string, number>}
   */
  const guideTermWeights = ({ query = "", auth, isSchoolManager: schoolMgr, locale } = {}) => {
    const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr });
    return termWeights(query, sectionsForKeys(keys, locale));
  };

  const headingCache = new Map();
  /** 볼 수 있는 안내의 제목·소제목 글 전체(줄마다 하나). 기능 이름이 나오는 곳이라 주제 낱말을 고를 때 쓴다. */
  const guideHeadings = ({ auth, isSchoolManager: schoolMgr, locale } = {}) => {
    const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr });
    const cacheKey = cacheKeyOf(keys, locale);
    if (headingCache.has(cacheKey)) return headingCache.get(cacheKey);
    const lines = [];
    for (const key of keys) {
      for (const { raw } of variantsOf(key, locale)) {
        for (const line of String(raw || "").split("\n")) {
          const match = line.trim().match(/^#{1,6}\s+(.+)$/);
          if (match && !/^목차$/.test(match[1].trim())) lines.push(match[1].trim());
        }
      }
    }
    const text = lines.join("\n");
    headingCache.set(cacheKey, text);
    return text;
  };

  /**
   * @param {{ query?: string, auth?: string, limit?: number, perDoc?: number, wholeSections?: boolean, locale?: string }} [opts]
   *   locale: 답할 언어. 그 언어판이 있는 문서는 그 판을, 없는 문서는 한국어판을 준다(위 「언어판」). 없거나 "ko"면 한국어판만.
   *   wholeSections: 고른 조각을 그것이 걸친 ## 절 전체로 넓혀 준다(발췌를 따로 고르는 Alter 도구용).
   *   끄면 조각 그대로라 본문을 프롬프트에 통째로 넣는 곳의 길이가 늘지 않는다.
   * @returns {Array<{ key: string, title: string, content: string, index: number }>}
   */
  const retrieveAlterGuide = ({
    query = "",
    auth,
    isSchoolManager: schoolMgr,
    limit,
    perDoc,
    wholeSections = false,
    locale,
    only,
  } = {}) => {
    const topK = limit ?? PROMPT_LIMITS.CHAT_RETRIEVE_CHUNK_LIMIT ?? 6;
    const maxPerDoc = perDoc ?? PROMPT_LIMITS.CHAT_RETRIEVE_PER_DOC ?? 3;
    const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr }).filter((key) => !only || only.includes(key)); // only: 이 문서들에서만
    if (keys.length === 0) return [];

    // 낱말 줄기("초안을"→"초안")로 찾고, 드문 낱말에 무게를 더 준다.
    const weights = termWeights(buildSearchQuery(query), sectionsForKeys(keys, locale));
    const tokens = [...weights.keys()];
    const boostKeys = new Set(hintedKeys(query).filter((k) => keys.includes(k)));
    const chunks = corpusForKeys(keys, locale);

    const scored = [];
    for (const chunk of chunks) {
      let score = tokenScore(chunk.text, tokens, weights);
      // 묻는 말이 소제목에 있는 조각이 그 일을 설명하는 자리다. 본문에 낱말만 스친 조각보다 먼저 준다
      score += tokenScore(headingsOf(chunk.text), tokens, weights);
      score += tokenScore(`${chunk.title} ${chunk.key}`.toLowerCase(), tokens, weights) * 2;
      if (boostKeys.has(chunk.key)) score += 8;
      if (score <= 0) continue;
      scored.push({ ...chunk, score });
    }

    scored.sort((a, b) => b.score - a.score || a.index - b.index);
    const rows = hasLocale(locale) ? oneVariantPerDoc(scored, locale) : scored;

    const perDocCount = new Map();
    const covered = new Set();
    const picked = [];
    for (const row of rows) {
      const starts = wholeSections ? row.section.starts.map((start) => `${row.key}:${start}`) : [];
      if (starts.length && starts.every((start) => covered.has(start))) continue;
      const n = perDocCount.get(row.key) || 0;
      if (n >= maxPerDoc) continue;
      perDocCount.set(row.key, n + 1);
      starts.forEach((start) => covered.add(start));
      picked.push({
        key: row.key,
        title: `${row.title} · 조각 ${row.index + 1}`,
        content: truncateText(
          (wholeSections && row.section.text) || row.text || "",
          PROMPT_LIMITS.CHAT_REFERENCE_CHARS || 4000
        ),
        index: row.index,
      });
      if (picked.length >= topK) break;
    }
    return picked;
  };

  const menuKeys = (auth, schoolMgr) =>
    guideKeysForAuth(auth, { isSchoolManager: schoolMgr }).filter(inMenu);

  const menuTitle = (key) => `${titleFromGuideMarkdown(DOCS[key], key)}${MENU_NOTES[key] || ""}`;

  /** 고를 수 있는 안내의 제목. 모델이 이 가운데서 읽을 것을 고른다(services/alterChatGuide.js). */
  const guideMenu = ({ auth, isSchoolManager: schoolMgr } = {}) =>
    menuKeys(auth, schoolMgr).map((key) => ({ key, title: menuTitle(key) }));

  /**
   * 고른 안내에서 읽을 곳: 짧으면 통째로, 길면 첫머리(누가·가는 길)와 물음에 맞는 조각. 제목이 목록에 없으면 전체에서 찾는다.
   * @param {{ titles?: string[], query?: string, auth?: string, isSchoolManager?: boolean, locale?: string }} [opts]
   */
  const readGuides = ({ titles = [], query = "", auth, isSchoolManager: schoolMgr, locale } = {}) => {
    const menu = guideMenu({ auth, isSchoolManager: schoolMgr });
    const only = titles.map((said) => (menu.find((one) => one.title === said) || menu.find((one) => one.title.includes(said) || said.includes(one.title)))?.key).filter(Boolean);
    if (!only.length) return retrieveAlterGuide({ query, auth, isSchoolManager: schoolMgr, locale, limit: GUIDE_PIECES });
    const room = Math.floor(GUIDE_READ_CHARS / only.length);
    return only.flatMap((key) => {
      const { lang, raw } = variantsOf(key, locale)[0];
      const title = titleFromGuideMarkdown(raw, key);
      const text = withoutPictures(raw);
      if (text.length <= room) return [{ key, title, content: text, index: 0 }]; // 말이 달라도(출결·출석) 빠지지 않게 통째로
      const pieces = Math.max(1, Math.floor(room / PIECE_CHARS) - 1);
      const found = retrieveAlterGuide({ query, auth, isSchoolManager: schoolMgr, locale, limit: pieces, perDoc: pieces, only: [key] });
      const intro = corpusForKeys([key], locale).find((chunk) => chunk.index === 0 && chunk.lang === lang);
      return [{ key, title: `${title} · 조각 1`, content: intro.text, index: 0 }, ...found.filter((hit) => hit.index !== 0)];
    });
  };

  /** 소제목의 첫 문단과, 물은 말과 가장 가까운 문단들(적힌 차례로) */
  const nearest = (text, score) => {
    const [first, ...rest] = withoutPictures(text.split("\n").slice(1).join("\n")).split(/\n\s*\n/).map((part, at) => ({ part: part.trim(), at })).filter((one) => one.part);
    if (!first) return "";
    const picked = [{ ...first, part: first.part.slice(0, EXCERPT_CHARS) }];
    let room = EXCERPT_CHARS - picked[0].part.length;
    for (const one of rest.map((part) => ({ ...part, score: score(part.part) })).sort((x, y) => y.score - x.score || x.at - y.at)) {
      if (one.part.length > room) continue;
      picked.push(one);
      room -= one.part.length;
    }
    return picked.sort((x, y) => x.at - y.at).map((one) => one.part).join("\n");
  };

  /** @type {Map<string, Array<{ title: string, heading: string, text: string }>>} 안내의 소제목마다 한 줄 */
  const placeCache = new Map();
  const placesForKeys = (keys, locale) => {
    const cacheKey = cacheKeyOf(keys, locale);
    if (!placeCache.has(cacheKey))
      placeCache.set(
        cacheKey,
        keys.flatMap((key) =>
          String(variantsOf(key, locale)[0].raw || "")
            .split(/\n(?=#{2,4} )/)
            .slice(1)
            .map((text) => ({ title: menuTitle(key), heading: text.split("\n")[0].replace(/^#+\s+/, "").trim(), text }))
        )
      );
    return placeCache.get(cacheKey);
  };

  /**
   * 물은 말의 낱말이 든 소제목들. 제목만 보고 안내를 고르면 「계정 없이 신청서 받기」가 「활동」 안내의 소제목인 줄 모르고
   * 「양식 관리」를 읽은 뒤 안내에 없다고 답했다(#2847 178묶음). 읽은 안내에 답이 없을 때 모델이 여기서 다시 고른다.
   * 제목만 주었더니 맞는 곳이 목록에 있어도 안내에 없다고 답했다(180묶음). 앞쪽은 물은 말과 가까운 문단까지 함께 준다.
   * @returns {Array<{ title: string, heading: string, excerpt: string }>} title은 readGuides에 그대로 준다
   */
  const guidePlaces = ({ query = "", auth, isSchoolManager: schoolMgr, locale } = {}) => {
    const places = placesForKeys(menuKeys(auth, schoolMgr), locale);
    const weights = termWeights(buildSearchQuery(query), places.map((one) => one.text));
    const tokens = [...weights.keys()];
    return places
      .map(({ title, heading, text }) => ({ title, heading, text, score: tokenScore(heading, tokens, weights) + tokenScore(text, tokens, weights) }))
      .filter((one) => one.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, SHELF)
      .map(({ title, heading, text }, at) => ({ title, heading, excerpt: at < SHOWN ? nearest(text, (part) => tokenScore(part, tokens, weights)) : "" }));
  };

  return { guideKeysForAuth, guideTermWeights, guideHeadings, retrieveAlterGuide, guideMenu, readGuides, guidePlaces };
};

const shipped = createGuideSearch({ docs: guideBundle.GUIDE_DOCS, localized: guideBundle.GUIDE_DOCS_BY_LOCALE });
export const { guideKeysForAuth, guideTermWeights, guideHeadings, retrieveAlterGuide, guideMenu, readGuides, guidePlaces } = shipped;
