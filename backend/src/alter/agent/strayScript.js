/**
 * 한국어 답에 섞인 다른 문자 낱말(러시아어·그리스어·아랍어·태국어·일본 가나 등)을 바로잡는다.
 * 저가 모델은 가끔 낱말 하나를 다른 언어 글자로 내놓는다(2026-12-11 8차 측정: "доступ 가능한 양식").
 * 코드는 그 낱말을 찾고, 뜻을 옮기는 일만 모델에게 한 번 맡긴다. 고친 글이 그 낱말 밖의 글자를
 * 하나라도 바꿨으면 받지 않는다(번역·다시 쓰기로 답이 바뀌지 않게). 사용자가 같은 문자를 썼으면 건드리지 않는다.
 */

import { hangulShare } from "../core/docContracts.js";

const STRAY_RE =
  /[\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Devanagari}\p{Script=Hiragana}\p{Script=Katakana}]+/gu;
const HAS_STRAY = new RegExp(STRAY_RE.source, "u");
/** 홀로 선 그리스 글자는 단위·수식 기호다(Ω·π·Δ). 낱말이 아니라 고치지 않는다(2026-12-26 tc-test-items: 그대로 두라는 문항의 Ω를 「옴」으로 바꿈). */
const SYMBOL_RE = /(?<!\p{Script=Greek})\p{Script=Greek}(?!\p{Script=Greek})/gu;
const withoutSymbols = (text) => String(text || "").replace(SYMBOL_RE, " ");
/** 한국어 글에 괄호 없이 섞인 두 글자 넘는 한자말(「점검하는 習慣이」). 여는 괄호 바로 뒤 병기(「정강(政綱)」)는 맞는 표기이고, 「(학생들의 感情)」처럼 괄호 안 끝에 섞인 것은 아니다. */
const HAN_RE = /(?<![(（「\p{Script=Han}])\p{Script=Han}{2,}/gu;
/** 한글에 바로 이어 붙은 한 글자 한자(「图형」·「단元」, 2026-12-26 teacher 7차·챗봇). 낱말 하나가 두 글자로 갈려 쓰인 것이다. */
const HAN_GLUED_RE = /(?<![(（「\p{Script=Han}])\p{Script=Han}(?=\p{Script=Hangul})|(?<=\p{Script=Hangul})\p{Script=Han}(?!\p{Script=Han})/gu;
/** 한글 낱말 한가운데서 영어 소문자로 바뀐 것(「논point」, 2026-12-26 챗봇 4차). 띄어 쓴 영어 낱말이나 「PDF로」는 아니다. */
const LATIN_GLUED_RE = /\p{Script=Hangul}+[a-z]{4,}(?![A-Za-z0-9.:/_-])/gu;
const HAS_HANGUL = /\p{Script=Hangul}/u;
const HAS_HAN = /\p{Script=Han}/u;
const HAN_TOPICS = "한자 한문 중국 일본 한시 고사성어".split(" ");
const hanWords = (body, message) => (HAS_HAN.test(message) || HAN_TOPICS.some((word) => message.includes(word)) ? [] : [...body.matchAll(HAN_RE), ...body.matchAll(HAN_GLUED_RE)]);
/** 「교务(교무)」처럼 한글과 한자가 섞인 낱말 뒤에 바른 낱말을 적어 둔 것(2026-12-26 챗봇 3차). 모델에게 묻지 않고 괄호 안 말로 바꾼다. */
const GLOSSED_RE = /([\p{Script=Hangul}\p{Script=Han}]+)[(（](\p{Script=Hangul}+)[)）]/gu;
const useGloss = (body) => body.replace(GLOSSED_RE, (all, word, gloss) => (HAS_HAN.test(word) && HAS_HANGUL.test(word) && word.length === gloss.length ? gloss : all));
/** 수 뒤에 홀로 선 한자 단위(「5分」, 2026-12-29 ch-15c). 뜻이 하나라 묻지 않고 바꾼다. */
const UNITS = { 分: "분", 時: "시", 年: "년", 月: "월", 日: "일", 名: "명", 回: "회", 個: "개" };
const UNIT_RE = new RegExp(`(?<=\\d)[${Object.keys(UNITS).join("")}](?!\\p{Script=Han})`, "gu");
const plainUnits = (body, message) => (HAS_HAN.test(message) || HAN_TOPICS.some((word) => message.includes(word)) || (hangulShare(body) ?? 0) < 0.5 ? body : body.replace(UNIT_RE, (unit) => UNITS[unit]));
const MAX_WORDS = 8;

/** 한국어 글에 섞인 다른 문자 낱말(차례대로, 같은 낱말은 한 번). 사용자 말에 있는 문자 낱말은 뺀다. */
export const strayWords = (text, message = "") => {
  const body = String(text || "");
  const share = hangulShare(body);
  if (share === null || share < 0.5) return [];
  // 사용자가 그런 문자로 물었으면(러시아어 낱말 뜻 묻기 등) 답에 있는 것이 맞다.
  if (HAS_STRAY.test(String(message || ""))) return [];
  const seen = new Set();
  const out = [];
  for (const [word] of [...withoutSymbols(body).matchAll(STRAY_RE), ...hanWords(body, String(message || "")), ...body.matchAll(LATIN_GLUED_RE)]) {
    if (seen.has(word) || String(message || "").includes(word)) continue;
    seen.add(word);
    out.push(word);
  }
  return out.slice(0, MAX_WORDS);
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 고친 글이 그 낱말 자리만 바꿨는가(낱말 밖 글자는 그대로, 다른 문자 낱말은 없음). */
export const onlyWordsChanged = (before, after, words) => {
  if (!after || HAS_STRAY.test(withoutSymbols(after))) return false;
  const segments = String(before).split(new RegExp(words.map(escape).join("|"), "u"));
  const re = new RegExp(`^${segments.map(escape).join("([^\\n]{1,40}?)")}$`, "su");
  return re.test(after) && !words.some((word) => after.includes(word));
};

const SYSTEM = [
  "한국어 글에 한국어가 아닌 글자로 쓴 낱말이 섞여 있습니다.",
  "<words>의 낱말만 앞뒤 뜻에 맞는 한국어 낱말로 바꾸세요. 그 밖의 글자·띄어쓰기·줄바꿈은 하나도 바꾸지 마세요.",
  "고친 전체 글만 쓰세요. 설명이나 따옴표는 쓰지 마세요.",
].join("\n");

/**
 * 섞인 낱말이 든 줄만 고친다. 문서 전체를 다시 쓰게 하면 다른 글자가 하나라도 달라져 고친 글을 버렸고, 「両손」이 남았다(2026-12-30 tx-lesson-cut).
 * @param {{ text: string, message?: string, generate?: Function|null }} params
 * @returns {Promise<string>} 고친 글, 고칠 수 없으면 원래 글
 */
export const fixStrayScript = async ({ text: raw, message = "", generate = null }) => {
  const text = plainUnits(String(raw || ""), String(message || ""));
  const body = strayWords(text, message).length ? useGloss(String(text)) : String(text || "");
  const words = strayWords(body, message);
  if (!words.length || typeof generate !== "function") return body;
  const lines = body.split("\n");
  const at = lines.flatMap((line, i) => (words.some((word) => line.includes(word)) ? [i] : []));
  const bad = at.map((i) => lines[i].trim()).join("\n");
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [{ role: "user", content: `<words>${words.join(", ")}</words>\n<text>\n${bad}\n</text>` }],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    const fixed = String(turn?.text || "")
      .replace(/^<text>\s*|\s*<\/text>$/g, "")
      .trim();
    if (!onlyWordsChanged(bad, fixed, words)) return body;
    fixed.split("\n").forEach((line, i) => (lines[at[i]] = lines[at[i]].replace(lines[at[i]].trim(), () => line)));
    return lines.join("\n");
  } catch {
    return body;
  }
};
