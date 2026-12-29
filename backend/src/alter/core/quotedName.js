/**
 * 사용자가 따옴표로 불러 준 이름은 그대로 쓴다는 계약.
 * 모델이 지은 제목이 사용자가 따옴표로 준 이름의 앞이나 뒤를 잘라 낸 것이면 그 이름으로 되돌린다
 * (#1194: 「[Muse 시험] 밤 점검 신청 양식」을 요청했는데 카드 제목이 「밤 점검 신청 양식」이었다).
 * 사용자가 다른 이름을 정해 달라고 한 경우처럼 따옴표 이름과 겹치지 않는 제목은 건드리지 않는다.
 */

import { mustSayLines } from "./counts.js";

const QUOTED = /'([^'\n]{2,120})'|"([^"\n]{2,120})"|‘([^’\n]{2,120})’|“([^”\n]{2,120})”|「([^」\n]{2,120})」|『([^』\n]{2,120})』/g;

const squash = (text) => String(text || "").replace(/\s+/g, "");

/** 말 속 따옴표 안의 글(앞뒤 공백 뺌). */
export const quotedNames = (message) =>
  [...String(message || "").matchAll(QUOTED)].map((match) => match.slice(1).find(Boolean).trim()).filter(Boolean);

/**
 * @param {string} title 모델이 정한 제목
 * @param {string} message 사용자 말
 * @returns {string} 따옴표 이름을 잘라 낸 제목이면 그 이름, 아니면 title 그대로
 */
export const keepQuotedName = (title, message) => {
  const short = squash(title);
  if (!short) return title;
  const names = quotedNames(message);
  if (names.some((name) => squash(name) === short)) return title;
  const fuller = names.filter((name) => {
    const full = squash(name);
    return full.length > short.length && (full.startsWith(short) || full.endsWith(short));
  });
  return fuller.length === 1 ? fuller[0] : title;
};

/**
 * 검색에 넘기는 질문이 사용자가 따옴표로 준 글자를 잃었으면 그 글자를 그대로 붙인다(#1242 14라운드).
 * 「'[Muse 시험]'이 들어간 양식」을 에이전트가 「Muse 시험이 들어간 양식」으로 바꿔 넘기자 괄호 없는 양식이 섞이고
 * 괄호 있는 양식 셋이 빠졌다. 검색 모델은 사용자 말을 보지 못하므로 질문에 남긴다.
 */
export const withQuotedNames = (question, message) => {
  const flat = squash(question);
  const lost = quotedNames(message).filter((name) => !flat.includes(squash(name)));
  if (!lost.length) return question;
  return `${question}\n(사용자가 따옴표로 준 글자, 그대로 찾기: ${lost.map((name) => `'${name}'`).join(", ")})`;
};

/**
 * 도구 결과가 「」로 적어 준 이름(글·일정·양식 제목 등) 가운데 숫자가 든 것. 답을 손볼 때 이 이름 안의 날짜는 건드리지 않는다.
 * 제목의 「12/15 업데이트」에 요일을 끼워 넣으면 없는 제목이 된다(#791). 요약(summary)과 답이 지킬 사실(mustSay, core/counts)을 함께 본다:
 * 검색 결과는 제목을 사실 줄에만 적어 「[Muse 시험] 12월15일 양식」이 「12월15일(화) 양식」이 됐다(#1242).
 * @param {{ summary?: unknown, mustSay?: unknown }} data 도구 결과
 * @returns {string[]}
 */
export const toolNamesWithDigits = (data) =>
  [data?.summary, ...mustSayLines(data?.mustSay)]
    .filter((one) => typeof one === "string")
    .flatMap((text) => [...text.matchAll(/「([^」\n]{3,80})」/g)].map((m) => m[1]))
    .filter((name) => /\d/.test(name));

/**
 * 따옴표 이름 가운데 앞뒤 가까이(따옴표 밖 window자 안)에 words 중 하나가 있는 것(#1353).
 * 「'수학 퀴즈'를 '2차 수학 퀴즈'라는 이름으로 복사해 줘」에서 새 이름만 고른다. 따옴표 안 글자는 보지 않는다.
 */
export const quotedNamesNear = (message, words, window = 12) => {
  const text = String(message || "");
  return [...text.matchAll(QUOTED)]
    .filter((match) => {
      const end = match.index + match[0].length;
      const around = `${text.slice(Math.max(0, match.index - window), match.index)} ${text.slice(end, end + window)}`;
      return words.some((word) => around.includes(word));
    })
    .map((match) => match.slice(1).find(Boolean).trim())
    .filter(Boolean);
};

/**
 * 이름(따옴표 안이든 밖이든)이 든 문장. 따옴표 안의 글은 「」로 비워 본문의 마침표로 문장이 잘리지 않게 한다. 없으면 "".
 * 한 말로 여러 글을 시킨 요청에서 그 글에 붙은 말만 보려고 쓴다(#1474 36R: 「첫 글은 공개로, 둘째 글은 비공개로」).
 */
export const sentenceAbout = (message, name) => {
  const want = squash(name);
  if (!want) return "";
  const blanked = String(message || "").replace(QUOTED, (...match) => (squash(match.slice(1, 7).find(Boolean)) === want ? "\u0000" : "「」"));
  const parts = blanked.split(/[.!?。\n]+/);
  const hit = parts.find((part) => part.includes("\u0000")) || parts.find((part) => squash(part).includes(want)) || "";
  return hit.replace(/\u0000/g, "「」").trim();
};

/**
 * 따옴표 안이 문장(마침표·물음표·느낌표로 끝남)인 것만 비운 말. 그런 따옴표 글은 이름이 아니라 저장·게시할 내용이다.
 * 업무 갈래를 고를 때 쓴다: 「학교 맥락에 추가해 줘: '… 채점은 절대평가로 한다.'」의 「채점」이 활동·평가 갈래를 열어
 * 쓰지 않을 도구 스키마를 실었다(2026-12-17 regress r6). 「'봄 소풍 신청서' 만들어 줘」 같은 이름은 그대로 둔다.
 */
export const withoutQuotedSentences = (message) =>
  String(message || "").replace(QUOTED, (all, ...groups) => (/[.!?。…]\s*$/.test(groups.slice(0, 6).find(Boolean) || "") ? "「」" : all));

/** 따옴표 안의 글을 비운 말(제목·본문 글자가 요청의 말로 읽히지 않게). */
export const withoutQuoted = (message) => String(message || "").replace(QUOTED, "「」");

/** 따옴표 안의 글을 비우되, 따옴표 안이 keep의 이름이면 그 이름만 남긴 말(문항 이름 「이름」은 남고 활동 제목은 비운다). */
export const withoutQuotedExcept = (message, keep = []) => {
  const names = new Set(keep.map((name) => String(name ?? "").trim()).filter(Boolean));
  return String(message || "").replace(QUOTED, (...match) => {
    const inner = String(match.slice(1, 7).find(Boolean) || "").trim();
    return names.has(inner) ? inner : "「」";
  });
};

/** 이 이름에 대한 말: 이름이 든 문장이 그 낱말(예: 「공개」)을 말하면 그 문장, 아니면 따옴표 글을 뺀 말 전체. */
export const wordsAbout = (message, name, word) => {
  const about = sentenceAbout(message, name);
  return about.includes(word) ? about : withoutQuoted(message);
};
