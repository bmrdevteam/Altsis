/**
 * 기안문(docResponse) 양식을 모델·바깥 AI에게 보일 모양으로(DB 없음).
 *
 * 2026-12-20 기안문 요청 품질(선생님 화면): 바깥 AI 요청에 양식 원본 HTML과 base64 로고가 그대로 실려 37,825자에서
 * 잘렸고, 정작 채울 칸 목록(writeSlots)은 잘린 뒤에 있어 바깥 AI가 보지 못했다. 까닭은 두 가지다.
 *  1. 그림 가리기(redactImagesForPrompt)가 마크다운 그림만 보고 HTML <img src="data:…">는 그대로 두었다(Alter 모델에도 같은 낭비).
 *  2. 바깥 AI는 칸 목록에 SLOT으로만 답하고 병합은 서버가 원본으로 하므로 HTML 골격이 필요 없는데도 원본·바탕 HTML을 둘 다 실었다.
 * 그래서 그림은 HTML에서도 자리표시로 바꾸고, 바깥 AI에게는 HTML 대신 읽기용 글(표는 「|」로)만 싣는다.
 */
import { replaceImages, replaceTags, trimRowEnd } from "../utils/htmlText.js";

const DATA_OR_LONG = /^(data:image\/|https?:\/\/\S{180,})/i;

/** HTML <img>의 data URL·아주 긴 주소를 <<KEEP_IMAGE_n>> 자리로. start는 앞서 바꾼 마크다운 그림 수. */
export const redactHtmlImages = (html, start = 0) => {
  let i = start;
  return String(html || "").replace(/<img\b[^<>]*>/gi, (tag) => {
    const src = tag.match(/\bsrc\s*=\s*(["'])([\s\S]*?)\1/i);
    if (!src || !DATA_OR_LONG.test(src[2])) return tag;
    i += 1;
    return tag.replace(src[0], `src="<<KEEP_IMAGE_${i}>>"`);
  });
};

/** 프롬프트용 그림 가리기: 마크다운 그림과 HTML <img>의 data URL·아주 긴 주소를 자리표시로(병합은 원본으로 한다). */
export const redactImages = (text) => {
  let i = 0;
  const marked = String(text || "").replace(/!\[([^\]]*)\]\((data:image\/[^)]+|https?:\/\/[^)\s]{180,})\)/gi, (_, alt) => {
    i += 1;
    return `![${String(alt || "").trim() || "image"}](<<KEEP_IMAGE_${i}>>)`;
  });
  return redactHtmlImages(marked, i);
};

/**
 * 「현재 응답 JSON」에 실을 값. 기안문 값은 그림을 가리고, 바깥 AI에게는 위 읽기용 문서로 대신해 싣지 않는다
 * (기안문 HTML과 base64 로고가 그대로 실려 요청이 수만 자가 되던 것).
 * @param {Set<string>} [slotted] 칸(SLOT)만 채우는 문서 칸의 id. HTML 대신 읽기용 글로 싣는다
 */
export const promptCurrentResponses = (current = {}, fields = [], handoff = false, slotted = new Set()) => {
  const docIds = new Set(fields.filter((f) => String(f?.type || "") === "docResponse").map((f) => String(f.fieldId)));
  const shown = (id, value) => (slotted.has(id) ? docResponseReadingText(value) : redactImages(value));
  return Object.fromEntries(
    Object.entries(current || {}).map(([id, value]) => [id, docIds.has(id) && typeof value === "string" ? (handoff ? "(위 문서 참고)" : shown(id, value)) : value])
  );
};

const ENTITIES = { "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };

/**
 * 그림은 [그림], 표의 칸 끝은 「 | 」, 줄·문단의 끝은 줄바꿈으로 바꾸고 나머지 태그는 걷는다.
 * @param {string} html
 * @param {string} [rowStart] 표 줄을 여는 태그 자리에 넣을 글. 없으면 다른 태그처럼 걷는다
 */
export const withoutTableTags = (html, rowStart = "") => {
  const pictures = replaceImages(replaceTags(String(html || ""), "[그림]", /<img\b[^>]*>/gi), "[그림]");
  const rows = rowStart ? replaceTags(pictures, rowStart, /<tr\b[^>]*>/gi) : pictures;
  const cells = rows.replace(/<\/p>\s*(?=<\/t[dh]>)/gi, "").replace(/<\/(td|th)>\s*/gi, " | ");
  const lines = replaceTags(cells, "\n", /<(br|\/p|\/tr|\/li|\/h[1-6]|\/div)\b[^>]*>/gi);
  return replaceTags(lines, "", /<[^>]+>/g);
};

/** 기안문을 읽기용 글로: 그림은 [그림], 칸은 「 | 」, 줄·문단은 줄바꿈. 채울 자리 표시((작성) 등)는 그대로 남는다. */
export const docResponseReadingText = (html) =>
  // 가린 그림 자리(<<KEEP_IMAGE_1>>)의 「>」에서 <img> 태그가 끝난 것으로 읽혀 뒤의 style이 글로 샜다.
  withoutTableTags(String(html || "").replace(/<<KEEP_IMAGE_\d+>>/g, ""))
    .replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (m) => ENTITIES[m])
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " "))
    .map((line) => trimRowEnd(line).trim())
    .filter(Boolean)
    .join("\n");

const isUpload = (value) => Boolean(value && typeof value === "object" && (value.url || value.key || value.originalName));

/** 채점할 답 하나를 읽을 글로. 손대지 않은 문서 양식은 쓰지 않은 것이고, 파일만 낸 답은 모델이 읽지 못한다. */
export const readAnswer = (field, value, max) => {
  const parts = (Array.isArray(value) ? value : [value]).filter((one) => one !== undefined && one !== null && one !== "");
  if (parts.length && parts.every(isUpload)) return { text: "", unread: true, clipped: false };
  const said = parts.map((one) => (typeof one === "object" ? JSON.stringify(one) : String(one))).join(", ");
  const reads = field.type === "docResponse" ? docResponseReadingText(said) : said.trim();
  const text = field.type === "docResponse" && reads === docResponseReadingText(field.content || "") ? "" : reads;
  return { text: text.slice(0, max), unread: false, clipped: text.length > max };
};

const clip = (text, max) => (text.length <= max ? text : `${text.slice(0, max)}…`);

/**
 * 작성 대상 필드 한 칸(docResponse)의 양식 부분. 채울 칸이 있으면(slotted) 모델은 칸에 넣을 글만 내고 서버가 원본에 넣으므로
 * 읽기용 글만 본다. 바깥 AI(handoff)도 같다. 칸을 찾지 못한 양식만 골격을 지켜 다시 써야 해 원본·바탕(그림 가림)을 싣는다.
 * 2026-12-30 피클 106묶음: 품의서 한 장에 27,309토큰. 같은 양식 HTML이 원본·바탕으로 두 번 실렸다(20,299자, 읽기용 글로는 480자).
 * @param {{ handoff?: boolean, slotted?: boolean, template: string, base: string, limit: number }} p template·base는 그림을 가린 것
 */
export const docResponsePromptBlock = ({ handoff = false, slotted = false, template, base, limit }) =>
  handoff || slotted
    ? `  문서(읽기용, 채울 칸은 아래 writeSlots)=\n<<<DOC\n${clip(docResponseReadingText(base || template), limit) || "(없음)"}\n>>>`
    : `  template=\n<<<TEMPLATE\n${clip(template, limit) || "(없음)"}\n>>>\n  baseDocument=\n<<<BASE\n${clip(base, limit) || "(없음)"}\n>>>`;
