/**
 * MCP(학교 밖 AI 앱)로 나가는 도구 결과의 마지막 경계. 도구는 Alter 채팅과 같은 결과를 만들고,
 * 학교 밖으로 내보내기 전에 여기서 한 번에 거른다. 도구마다 따로 고치면 새 도구·새 칸에서 다시 샌다.
 *
 * 2026-12-19 Claude 앱 커넥터 실측에서 나온 것:
 * - 내 일정 메모(개인이 자유롭게 적는 칸)에 학생 9명 이름이 그대로 나갔다. 학생 정보는 내보내지 않기로 했지만
 *   개인 메모라 학생 정보 표시(studentData)가 걸리지 않았다. → 개인 메모 칸을 지우고, 어느 칸에 있든
 *   이 학교 학생 이름은 「학생」으로 가린다(제목·설명처럼 지우면 안 되는 칸에 든 이름까지).
 * - 요약에 「답하세요」「답장 초안에 넣지 말고」「Alter가 볼 수 없습니다」 같은 Alter 채팅용 지시가 남았다.
 *   → 도구는 그런 말을 answerGuide 칸에 두고(server.js가 지운다), 요약·표시·덧말(narrative) 칸에 남은
 *   지시 문장은 여기서 뺀다. MCP는 자료만 준다.
 * - 화면 링크가 /admin/... 같은 상대 경로라 밖의 에이전트가 열 수 없었다. → 사이트 주소를 붙인 url로 바꾼다.
 */

import { factOnly } from "../core/answerFacts.js";

/** 사람이 자기만 보려고 자유롭게 적는 칸. 무엇이 들었는지 알 수 없어 통째로 내보내지 않는다. */
export const PRIVATE_TEXT_KEYS = Object.freeze(["memo", "memos", "privateNote"]);

/** 도구가 쓴 설명 글이 드는 칸. 여기서만 지시 문장을 뺀다(제목·발췌 같은 자료 칸은 그대로). */
export const NARRATIVE_KEYS = Object.freeze(["summary", "display", "note"]);

/** 학생 이름을 가린 자리. */
export const NAME_MASK = "학생";

const HANGUL = /[가-힣]/;
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 학생 이름을 가리는 함수(웹 검색어 tools/lib/outboundText.js도 쓴다). 세 글자 이상은 뒤에 조사가 붙어도 가리고(「김민수는」),
 * 두 글자 이름은 앞뒤가 한글이 아닐 때만 가린다(「이슬」이 「이슬비」를 가리지 않게).
 * @param {string[]} names
 * @returns {(text: string) => string}
 */
export const nameMasker = (names = [], mask = NAME_MASK) => {
  const clean = [...new Set((names || []).map((name) => String(name || "").replace(/\s+/g, "").trim()))]
    .filter((name) => name.length >= 2 && name.length <= 20)
    .sort((a, b) => b.length - a.length);
  if (!clean.length) return (text) => text;
  const long = clean.filter((name) => name.length >= 3 || !HANGUL.test(name)).map(escapeRegex);
  const short = clean.filter((name) => name.length < 3 && HANGUL.test(name)).map(escapeRegex);
  const parts = [];
  if (long.length) parts.push(`(?:${long.join("|")})`);
  if (short.length) parts.push(`(?<![가-힣])(?:${short.join("|")})(?![가-힣])`);
  const re = new RegExp(parts.join("|"), "g");
  return (text) => (typeof text === "string" && text ? text.replace(re, mask) : text);
};

/**
 * 도구가 쓴 설명 글에서 Alter 채팅에게 답하는 법을 시키는 문장(「…답하세요」「…넣지 말고 …」)을 뺀다.
 * 도구는 그런 말을 answerGuide에 따로 두는 것이 먼저이고(MCP는 그 칸을 지운다), 이건 요약에 남은 문장을 막는
 * 마지막 경계다. 지시 문장 판정은 답의 빠뜨린 사실을 돌려보낼 때 쓰는 것(core/answerFacts factOnly)과 같다.
 * 줄 나눔은 지키고, 모든 문장이 지시였으면 빈 글이 된다.
 */
export const withoutAnswerDirectives = (text) => {
  const raw = String(text ?? "");
  if (!raw.trim()) return raw;
  return raw
    .split("\n")
    .map((line) => factOnly(line))
    .filter(Boolean)
    .join("\n");
};

const trimSlash = (value) => String(value || "").replace(/\/+$/, "");

/** 화면 상대 경로(「/admin/schools/…」)를 사이트 주소를 붙인 주소로. 사이트 주소를 모르거나 이미 주소면 null. */
export const absoluteUrl = (path, siteUrl) => {
  const base = trimSlash(siteUrl);
  const text = String(path || "");
  if (!base || !/^https?:\/\//.test(base) || !text.startsWith("/") || text.startsWith("//")) return null;
  return `${base}${text}`;
};

const MAX_DEPTH = 12;

/**
 * 도구 결과를 MCP로 내보낼 모양으로 거른다.
 * @param {unknown} value 도구 결과
 * @param {{ drop?: Iterable<string>, maskName?: (text: string) => string, siteUrl?: string }} options
 *   drop: 지울 칸(도구의 mcpRedact와 모델에게만 주는 칸). 개인 메모 칸은 늘 지운다.
 */
export const shapeMcpOutput = (value, { drop = [], maskName = (text) => text, siteUrl = "" } = {}) => {
  const dropKeys = new Set([...drop, ...PRIVATE_TEXT_KEYS]);
  const narrative = new Set(NARRATIVE_KEYS);
  const walk = (item, key, depth) => {
    if (typeof item === "string") return maskName(narrative.has(key) ? withoutAnswerDirectives(item) : item);
    if (depth > MAX_DEPTH || item == null || typeof item !== "object") return item;
    if (Array.isArray(item)) return item.map((one) => walk(one, key, depth + 1));
    const out = {};
    for (const [name, one] of Object.entries(item)) {
      if (dropKeys.has(name)) continue;
      const url = name === "path" ? absoluteUrl(one, siteUrl) : null;
      if (url) out.url = url;
      else out[name] = walk(one, name, depth + 1);
    }
    return out;
  };
  return walk(value, "", 0);
};
