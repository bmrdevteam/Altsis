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
  for (const [word] of body.matchAll(STRAY_RE)) {
    if (seen.has(word)) continue;
    seen.add(word);
    out.push(word);
  }
  return out.slice(0, MAX_WORDS);
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** 고친 글이 그 낱말 자리만 바꿨는가(낱말 밖 글자는 그대로, 다른 문자 낱말은 없음). */
export const onlyWordsChanged = (before, after, words) => {
  if (!after || HAS_STRAY.test(after)) return false;
  const segments = String(before).split(new RegExp(words.map(escape).join("|"), "u"));
  const re = new RegExp(`^${segments.map(escape).join("([^\\n]{1,40}?)")}$`, "su");
  return re.test(after);
};

const SYSTEM = [
  "한국어 글에 한국어가 아닌 글자로 쓴 낱말이 섞여 있습니다.",
  "<words>의 낱말만 앞뒤 뜻에 맞는 한국어 낱말로 바꾸세요. 그 밖의 글자·띄어쓰기·줄바꿈은 하나도 바꾸지 마세요.",
  "고친 전체 글만 쓰세요. 설명이나 따옴표는 쓰지 마세요.",
].join("\n");

/**
 * @param {{ text: string, message?: string, generate?: Function|null }} params
 * @returns {Promise<string>} 고친 글, 고칠 수 없으면 원래 글
 */
export const fixStrayScript = async ({ text, message = "", generate = null }) => {
  const body = String(text || "");
  const words = strayWords(body, message);
  if (!words.length || typeof generate !== "function") return body;
  try {
    const turn = await generate({
      systemInstruction: SYSTEM,
      messages: [{ role: "user", content: `<words>${words.join(", ")}</words>\n<text>\n${body}\n</text>` }],
      tools: [],
      toolChoice: "none",
      forceFinal: true,
    });
    const fixed = String(turn?.text || "")
      .replace(/^<text>\s*|\s*<\/text>$/g, "")
      .trim();
    return onlyWordsChanged(body.trim(), fixed, words) ? fixed : body;
  } catch {
    return body;
  }
};
