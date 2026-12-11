/**
 * Alter chat: 공식 안내 문서 인메모리 검색
 */
import { GUIDE_DOCS } from "../data/guideDocs.generated.js";
import { chunkText, buildSearchQuery } from "./aiLibraryChunks.js";
import { PROMPT_LIMITS, truncateText } from "./aiPromptPolicy.js";
import { termWeights, weightOf } from "../alter/core/searchTerms.js";

/** @type {Record<string, string>} */
const DOCS = GUIDE_DOCS || {};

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

/**
 * @param {string} [auth]
 * @returns {string[]}
 */
export const guideKeysForAuth = (auth, opts = {}) => {
  const keys = Object.keys(DOCS);
  const allow = (prefixes) =>
    keys.filter((k) => prefixes.some((p) => k === p || k.startsWith(p)));
  if (auth === "owner") {
    return allow(["INDEX.md", "user-guide/", "admin-guide/", "getting-started/"]);
  }
  const schoolMgr =
    typeof opts.isSchoolManager === "boolean"
      ? opts.isSchoolManager
      : auth === "admin" || auth === "manager";
  if (auth === "admin" || schoolMgr) {
    return allow(["INDEX.md", "user-guide/", "admin-guide/"]);
  }
  return allow(["INDEX.md", "user-guide/"]);
};

/** 한국어 메뉴·기능어 → 문서 키 가산 */
const KEY_HINTS = [
  { re: /문서\s*(메뉴|함|페이지|화면)|출력\s*양식|미리보기|인쇄/, keys: ["user-guide/docs.md"] },
  { re: /보드|할\s*일/, keys: ["user-guide/boards.md"] },
  { re: /결재|회람|승인\s*(요청|결과|선|보기)/, keys: ["user-guide/approval.md"] },
  { re: /기록|행동특성|생기부/, keys: ["user-guide/archive.md"] },
  { re: /평가|멘토/, keys: ["user-guide/evaluation.md"] },
  { re: /일정|캘린더/, keys: ["user-guide/calendar.md"] },
  { re: /목표/, keys: ["user-guide/goals.md"] },
  { re: /수업|강의계획|수강|개설/, keys: ["user-guide/courses.md"] },
  { re: /채팅|Alter|알터|DM/, keys: ["user-guide/chat.md"] },
  { re: /알림|푸시|이메일\s*알림/, keys: ["user-guide/notifications.md"] },
  { re: /설정|테마/, keys: ["user-guide/settings.md"] },
  { re: /학기|시즌|쿼터/, keys: ["admin-guide/season-management.md"] },
  { re: /양식\s*관리|출력\s*양식/, keys: ["admin-guide/form-management.md"] },
  { re: /아카데미|공개\s*웹사이트|사이트\s*게시/, keys: ["admin-guide/academy-management.md"] },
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

/** @type {Map<string, Array<{ key: string, title: string, index: number, text: string, section: { text: string, starts: number[] } }>>} */
const corpusCache = new Map();

const corpusForKeys = (keys) => {
  const cacheKey = keys.slice().sort().join("|");
  const cached = corpusCache.get(cacheKey);
  if (cached) return cached;
  const chunks = [];
  for (const key of keys) {
    const raw = DOCS[key];
    if (!raw) continue;
    const title = titleFromGuideMarkdown(raw, key);
    const pieces = chunkText(raw);
    pieces.forEach((text, index) => {
      chunks.push({ key, title, index, text, section: sectionForChunk(raw, text) });
    });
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

/** @type {Map<string, string[]>} 권한별 안내 문서의 ## 절 목록(낱말 무게용) */
const sectionCache = new Map();

const sectionsForKeys = (keys) => {
  const cacheKey = keys.slice().sort().join("|");
  const cached = sectionCache.get(cacheKey);
  if (cached) return cached;
  const sections = [];
  for (const key of keys) {
    const raw = DOCS[key];
    if (!raw) continue;
    for (const part of String(raw).split(/\n(?=## )/)) if (part.trim()) sections.push(part);
  }
  sectionCache.set(cacheKey, sections);
  return sections;
};

/**
 * 검색어 낱말마다 무게. 볼 수 있는 안내 문서의 절 가운데 그 낱말이 드물수록 크다.
 * 찾기와 발췌 고르기가 같은 무게를 쓰게 내보낸다.
 * @returns {Map<string, number>}
 */
export const guideTermWeights = ({ query = "", auth, isSchoolManager: schoolMgr } = {}) => {
  const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr });
  return termWeights(query, sectionsForKeys(keys));
};

const headingCache = new Map();
/** 볼 수 있는 안내의 제목·소제목 글 전체(줄마다 하나). 기능 이름이 나오는 곳이라 주제 낱말을 고를 때 쓴다. */
export const guideHeadings = ({ auth, isSchoolManager: schoolMgr } = {}) => {
  const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr });
  const cacheKey = keys.slice().sort().join("|");
  if (headingCache.has(cacheKey)) return headingCache.get(cacheKey);
  const lines = [];
  for (const key of keys) {
    for (const line of String(DOCS[key] || "").split("\n")) {
      const match = line.trim().match(/^#{1,6}\s+(.+)$/);
      if (match && !/^목차$/.test(match[1].trim())) lines.push(match[1].trim());
    }
  }
  const text = lines.join("\n");
  headingCache.set(cacheKey, text);
  return text;
};

/**
 * @param {{ query?: string, auth?: string, limit?: number, perDoc?: number, wholeSections?: boolean }} [opts]
 *   wholeSections: 고른 조각을 그것이 걸친 ## 절 전체로 넓혀 준다(발췌를 따로 고르는 Alter 도구용).
 *   끄면 조각 그대로라 본문을 프롬프트에 통째로 넣는 곳의 길이가 늘지 않는다.
 * @returns {Array<{ key: string, title: string, content: string, index: number }>}
 */
export const retrieveAlterGuide = ({
  query = "",
  auth,
  isSchoolManager: schoolMgr,
  limit,
  perDoc,
  wholeSections = false,
} = {}) => {
  const topK = limit ?? PROMPT_LIMITS.CHAT_RETRIEVE_CHUNK_LIMIT ?? 6;
  const maxPerDoc = perDoc ?? PROMPT_LIMITS.CHAT_RETRIEVE_PER_DOC ?? 3;
  const keys = guideKeysForAuth(auth, { isSchoolManager: schoolMgr });
  if (keys.length === 0) return [];

  // 낱말 줄기("초안을"→"초안")로 찾고, 드문 낱말에 무게를 더 준다.
  const weights = termWeights(buildSearchQuery(query), sectionsForKeys(keys));
  const tokens = [...weights.keys()];
  const boostKeys = new Set(hintedKeys(query).filter((k) => keys.includes(k)));
  const chunks = corpusForKeys(keys);

  const scored = [];
  for (const chunk of chunks) {
    let score = tokenScore(chunk.text, tokens, weights);
    score += tokenScore(`${chunk.title} ${chunk.key}`.toLowerCase(), tokens, weights) * 2;
    if (boostKeys.has(chunk.key)) score += 8;
    if (score <= 0) continue;
    scored.push({ ...chunk, score });
  }

  scored.sort((a, b) => b.score - a.score || a.index - b.index);

  const perDocCount = new Map();
  const covered = new Set();
  const picked = [];
  for (const row of scored) {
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
