/**
 * 대화 답의 모양을 코드가 고른다. No domain imports.
 *
 * 답은 채팅 말풍선이지 문서가 아니다. 저가 모델은 실행마다 목록 꼴을 바꾸고, 목록 한 줄을 "### 3."처럼
 * 제목으로 찍거나 글머리표와 번호를 한 목록에 섞었다(2026-12-11 9차 측정: 할 일 답 "•, •, 3." 큰 제목,
 * 수업 개설 안내의 단계가 큰 제목). 규칙을 프롬프트에 더 얹지 않고 여기서 한 꼴로 맞춘다.
 * - 제목(#)은 굵은 줄로, 제목으로 찍힌 번호 줄은 번호 목록 줄로 내린다.
 * - "•"·"*" 글머리표는 "- "로.
 * - 번호 제목이 여럿이고 저마다 내용이 있으면 갈래 제목이라 번호를 둔 굵은 줄로.
 * - 한 목록에 글머리표와 번호가 뒤섞이면 차례대로 번호를 다시 붙인다.
 * 코드 블록(```) 안은 건드리지 않는다.
 */

import { evenTableRules } from "./tableRule.js";

const HEADING = /^#{1,6}\s+(.+?)\s*#*\s*$/;
const NUMBERED = /^(\d{1,2})[.)]\s+(.*)$/;
const BULLET = /^(?:[-*•·])\s+(.*)$/;

const demote = (line) => {
  const m = line.match(HEADING);
  if (!m) return line;
  const body = m[1].trim();
  if (NUMBERED.test(body) || BULLET.test(body)) return body;
  return /^\*\*.*\*\*$/.test(body) ? body : `**${body}**`;
};

/**
 * 번호 제목(「### 2. 빠진 내용」)이 둘 넘게 있고 저마다 아래에 내용이 있으면 목록 줄이 아니라 갈래 제목이다. 목록으로 내리면 아래 목록과 한 덩어리가 되어
 * 「10. 정기회 예외 / 11. 확인할 점 / 12. …」처럼 번호가 끝까지 이어졌다(2026-12-27 tc-doc-rule-short·tc-item-analysis).
 */
const boldSectionHeads = (lines) => {
  const heads = lines.flatMap((line, n) => (NUMBERED.test(line.match(HEADING)?.[1].trim() || "") ? [n] : []));
  const hasBody = (n) => {
    const next = lines.slice(n + 1).find((line) => line.trim());
    return Boolean(next) && !HEADING.test(next);
  };
  if (heads.length < 2 || !heads.every(hasBody)) return lines;
  return lines.map((line, n) => (heads.includes(n) ? `**${line.match(HEADING)[1].replace(/\*\*/g, "").trim()}**` : line));
};

const bulletize = (line) => {
  const m = line.match(/^[•·*]\s+(.*)$/);
  return m ? `- ${m[1]}` : line;
};

/**
 * 줄 맨 앞의 날짜 「1. 3.(일)은 주말이라」는 목록 번호가 아니다. 그대로 두면 앞 목록에 이어진 번호로 보여 「4. 3.(일)」이 되고
 * (2026-12-27 of-week-plan-real), 화면의 마크다운도 번호로 읽는다. 「1월 3일(일)」로 적는다.
 */
const LEADING_DAY = /^((?:[-*•·]\s+)?(?:\*\*)?)(\d{1,2})\. (\d{1,2})\.(?=\s?\([^)\s]\))/;
const spellLeadingDay = (line) =>
  line.replace(LEADING_DAY, (all, lead, month, day) => (month >= 1 && month <= 12 && day >= 1 && day <= 31 ? `${lead}${Number(month)}월 ${Number(day)}일` : all));

/**
 * 표 밖의 <br>은 줄바꿈이다. 화면의 마크다운은 꼬리표를 글자로 보인다(2026-12-27 tc-draft-result: 답 첫 줄 아래에 「<br>」).
 * 표 줄과 글자로 적은 것(`<br>`)은 둔다: 표에서는 줄을 바꾸면 칸이 깨진다.
 */
const BREAK_TAG = /[ \t]*<br\s*\/?>[ \t]*/gi;
const breakTags = (line) => (line.trimStart().startsWith("|") || line.includes("`") ? line : line.replace(BREAK_TAG, "\n"));

/** 맨 앞(들여쓰기 없는) 목록 줄의 꼴. 목록 줄이 아니면 null. */
const itemKind = (line) => (NUMBERED.test(line) ? "number" : BULLET.test(line) ? "bullet" : null);

/**
 * 번호가 1부터 차례로 이어진 덩어리 하나와 그 앞이나 뒤의 글머리표는 서로 다른 목록이다. 하나로 보면 보기 1~4 아래의
 * 「- 정답」이 5번 보기가 된다(2026-12-26 teacher 측정 퀴즈). 번호가 1부터가 아니거나 글머리표가 사이에 끼면 섞인 목록이다.
 */
const separateLists = (lines, items) => {
  const at = items.flatMap((k, n) => (itemKind(lines[k]) === "number" ? [n] : []));
  return at.length > 1 && at.every((n, i) => n === at[0] + i && Number(lines[items[n]].match(NUMBERED)[1]) === i + 1);
};

/**
 * 앞 갈래의 글머리표로 시작한 덩어리도 같다. 번호 줄마다 바로 아래에 글머리표가 둘 넘게 달렸으면 번호 줄은 소제목이다. 한 목록으로 세면 「2. 특색」 아래의 활동들이
 * 3·4·5번 항목이 되어 어디까지가 한 갈래인지 사라진다(2026-12-26 web 측정 학교 조사 답).
 */
const sectionHeads = (lines, items) => {
  const kinds = items.map((k) => itemKind(lines[k]));
  return kinds.every((kind, n) => kind !== "number" || (kinds[n + 1] === "bullet" && kinds[n + 2] === "bullet"));
};

/** 한 목록 안에서 글머리표와 번호가 섞였으면 번호를 차례로 다시 붙인다. */
const unifyLists = (lines) => {
  const out = [...lines];
  let i = 0;
  while (i < out.length) {
    if (!itemKind(out[i])) {
      i += 1;
      continue;
    }
    // 목록 덩어리: 맨 앞 목록 줄, 들여쓴 줄, 목록 줄 사이의 빈 줄 하나까지.
    const items = [];
    let j = i;
    while (j < out.length) {
      const line = out[j];
      if (itemKind(line)) items.push(j);
      else if (/^\s+\S/.test(line)) {
        // 들여쓴 하위 줄·이어지는 줄
      } else if (!line.trim() && j + 1 < out.length && itemKind(out[j + 1])) {
        // 목록 줄 사이 빈 줄
      } else break;
      j += 1;
    }
    const kinds = new Set(items.map((k) => itemKind(out[k])));
    if (kinds.size > 1 && sectionHeads(out, items)) {
      for (const k of items) if (itemKind(out[k]) === "number") out[k] = out[k].includes("**") ? out[k] : `**${out[k]}**`;
    } else if (kinds.size > 1 && !separateLists(out, items)) {
      items.forEach((k, n) => {
        const body = out[k].match(NUMBERED)?.[2] ?? out[k].match(BULLET)?.[1] ?? out[k];
        out[k] = `${n + 1}. ${body}`;
      });
    }
    i = j;
  }
  return out;
};

// 굵게(**…**)가 문장부호로 끝나고 바로 한글 조사가 붙으면("**12월 16일(수)**까지") 마크다운 규칙상 닫히지 않아
// 화면에 ** 기호가 그대로 보인다(2026-12-12 실측: 회의록 본문). 붙은 낱말을 굵게 안으로 넣어 닫히게 한다.
// 여는 쪽도 같다: 낱말 바로 뒤의 "**(월)**"은 열리지 않으므로 여는 표시를 낱말 앞으로 옮긴다.
const CLOSE_THEN_WORD = /\*\*(?=[^\s*])([^*\n]*?[\p{P}\p{S}])\*\*([\p{L}\p{N}]+)/gu;
const WORD_THEN_OPEN = /(?<![\p{L}\p{N}*])([\p{L}\p{N}]+)\*\*(?=[\p{P}\p{S}])([^*\n]*?[^\s*])\*\*/gu;

/** 한글에 붙은 굵게 표시가 닫히고 열리도록 붙은 낱말을 굵게 안으로 넣는다. */
export const fixCjkEmphasis = (text) =>
  String(text || "")
    .split(/(```[\s\S]*?```)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(CLOSE_THEN_WORD, (_m, inner, word) => `**${inner}${word}**`)
            .replace(WORD_THEN_OPEN, (_m, word, inner) => `**${word}${inner}**`)
    )
    .join("");

/** @param {string} text */
/**
 * 모델이 지어 쓴 카드·단추 꼬리표(<card tool="학교 링크" …>링크 삭제</card>). 카드는 서버가 따로 그리므로 글에 남으면
 * 원문이 그대로 보였다(#1969). 꼬리표째 지우고, 꼬리표만 있던 줄은 빈 줄로 둔다.
 */
const CARD_MARKUP = /<(card|button|confirm)\b[^>]*>[^<]{0,200}<\/\1\s*>|<(?:card|button|confirm)\b[^>]*\/>/gi;

/** 글에서 지어 쓴 카드 꼬리표를 지운다(코드 블록 밖에서만 부른다). */
export const dropCardMarkup = (text) => String(text || "").replace(CARD_MARKUP, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");

export const chatMarkdown = (text) => {
  const raw = String(text || "");
  if (!raw.trim()) return raw;
  const parts = raw.split(/(```[\s\S]*?```)/);
  return parts
    .map((part, index) => {
      if (index % 2 === 1) return part;
      const lines = fixCjkEmphasis(evenTableRules(dropCardMarkup(part))).split("\n").map(breakTags).join("\n").split("\n");
      return unifyLists(boldSectionHeads(lines.map(spellLeadingDay)).map((line) => bulletize(demote(line)))).join("\n");
    })
    .join("");
};

// 안내 문서 제목을 출처로 단 줄("안내 근거: 수업 관리, 채팅."). 바로가기가 이미 안내를 보여 주고,
// 사용자는 "「채팅」 안내"가 무엇인지 모른다(2026-12-11 7·9차 측정에서 되풀이).
const GUIDE_SOURCE = /[ \t]*(?:\*\*)?[ \t]*(?:안내\s*(?:근거|출처)|참고한\s*안내|참고\s*안내)[ \t]*[:：][ \t]*[^\n.。]{1,80}[.。]?(?:\*\*)?/g;
const ASKS_SOURCE = /근거|출처|어디(?:서|에)\s*(?:나와|봤|찾)|source/i;

/** 사용자가 근거를 묻지 않았으면 안내 출처 꼬리표를 지운다. */
export const dropGuideSourceLabel = (text, message = "") => {
  const raw = String(text || "");
  if (ASKS_SOURCE.test(String(message || ""))) return raw;
  const out = raw.replace(GUIDE_SOURCE, "");
  return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
};
