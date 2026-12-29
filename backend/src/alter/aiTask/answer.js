/**
 * AI 작업 요청의 답변 읽기(DB 없음). 개인 AI 앱이 준 답은 모양이 조금씩 흐트러진다(표시 줄 앞뒤 인사말, 통째로 감싼
 * 코드 블록, 제목 표시 없음). 정한 모양을 요구하기보다 너그럽게 읽고, 무엇을 읽었는지 선생님께 보여 준다
 * (Formswrite처럼 붙인 답에서 문항·정답을 알아서 읽는 방식, 2026-12-19 선생님이 고른 사례).
 */
import { formQuestions } from "../../utils/formQuestions.js";
import { WEB_DOC_MAX_BYTES, webPageFrom } from "../core/webPage.js";
import { answerCodeIn } from "./contract.js";

// 받는 한도는 받은 것을 쓰는 곳의 한도에서 온다. 한도를 넘으면 자르지 않고 알린다(2026-12-19 웹 문서가 2만 자에서 잘림).
export const ANSWER_MAX = 400_000;
export const DOC_CONTENT_MAX = 100_000;
const DOC_TITLE_MAX = 120;
export const FALLBACK_TITLE = "AI가 쓴 문서";
export const WEB_FALLBACK_TITLE = "AI가 만든 웹 문서";

const count = (n) => n.toLocaleString("ko-KR");
const kb = (bytes) => count(Math.ceil(bytes / 1024));
export const tooLongText = (length) => `답변이 너무 길어요(${count(length)}자, ${count(ANSWER_MAX)}자까지).`;

const ANSWER_MARK_LINE = /^\s*\[\s*altsis[^\]\n]*\]\s*$/i;
const WHOLE_FENCE = /^```[a-z]*\s*\n([\s\S]*?)\n```\s*$/i;
const TABLE_LINE = /^\s*\|.*\|\s*$/;
const HEADING = /^\s*#{1,6}\s+/;

/** 답변 표시 줄을 빼고, 전체를 감싼 코드 블록을 벗긴다. */
export const cleanAnswer = (text) => {
  const lines = String(text ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !ANSWER_MARK_LINE.test(line));
  let body = lines.join("\n").trim();
  const fenced = body.match(WHOLE_FENCE);
  if (fenced) body = fenced[1].trim();
  return body;
};

const PAGE_START = /<!doctype\s+html|<html[\s>]/i;
const FENCE_LINE = /^\s*(`{3,}|~{3,})\s*(html?)?\s*$/i;
const PAGE_END = /<\/html>/gi;

/** 마지막 </html>까지(뒤에 붙은 설명 글은 뺀다). 없으면 그대로. */
const upToPageEnd = (html) => {
  let end = -1;
  for (const m of html.matchAll(PAGE_END)) end = m.index + m[0].length;
  return end > 0 ? html.slice(0, end) : html;
};

/** 코드 블록 안쪽(앞뒤 글 사이에 있어도, 닫히지 않았어도). 블록이 없으면 null. */
const fencedBody = (body, langOnly) => {
  const lines = body.split("\n");
  const open = lines.findIndex((line) => {
    const m = line.match(FENCE_LINE);
    return m && (!langOnly || m[2]);
  });
  if (open < 0) return null;
  const fence = lines[open].trim().match(/^(`{3,}|~{3,})/)[1];
  const close = lines.findIndex((line, i) => i > open && line.trim().startsWith(fence) && !line.trim().slice(fence.length).trim());
  return lines.slice(open + 1, close > open ? close : undefined).join("\n").trim();
};

/**
 * 답 글 속 웹 페이지 HTML: 통째로 감싼 블록, 설명 글 사이의 ```html 블록(앱이 끊어 닫히지 않았어도), 감싸지 않은 페이지.
 * 앱 답은 「여기 웹 문서예요:」 같은 앞뒤 글을 붙이므로 본문 전체가 페이지일 때만 보던 판별로는 웹 문서를 놓쳤다.
 */
export const pageInAnswer = (body) => {
  const whole = webPageFrom(body);
  if (whole) return upToPageEnd(whole);
  const fenced = fencedBody(body, true);
  if (fenced && webPageFrom(fenced)) return upToPageEnd(fenced);
  const at = body.search(PAGE_START);
  return at >= 0 ? upToPageEnd(body.slice(at).trim()) : null;
};

/** 페이지가 끝까지 왔는지: <html>을 열었으면 </html>로 끝나야 하고, 열린 <script>는 모두 닫혀야 한다. */
export const pageEnded = (html) => {
  const t = String(html || "").trim();
  if (/<html[\s>]/i.test(t) && !/<\/html>$/i.test(t)) return false;
  return (t.match(/<script\b/gi) || []).length === (t.match(/<\/script>/gi) || []).length;
};

/** 「이어서 써 줘」로 받은 뒷부분을 앞부분에 붙인다. 뒷부분을 감싼 코드 블록과 앞뒤 인사말은 뺀다. */
export const joinContinuation = (partial, body) => {
  const inner = fencedBody(body, false);
  const tail = (inner ?? body).trim();
  return upToPageEnd(`${String(partial).replace(/\s+$/, "")}\n${tail}`);
};

/** 웹 문서 답: 크기 한도(화면이 실행하는 한도)를 넘으면 자르지 않고 알린다. 끝까지 왔는지도 본다. */
const readPage = (code, html, continued) => {
  const bytes = Buffer.byteLength(html, "utf8");
  if (bytes > WEB_DOC_MAX_BYTES) return { error: `웹 문서가 너무 커요(${kb(bytes)}KB, ${kb(WEB_DOC_MAX_BYTES)}KB까지). 앱에 더 짧게 다시 만들어 달라고 해 주세요.` };
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").replace(/\s+/g, " ").trim();
  const read = [`웹 문서 ${kb(bytes)}KB`, continued ? "이어 받은 답을 붙임" : ""].filter(Boolean).join(" · ");
  return { code, title: (title || WEB_FALLBACK_TITLE).slice(0, DOC_TITLE_MAX), content: html, docType: "web", read, complete: pageEnded(html) };
};

/** 문단(빈 줄로 나뉜 덩어리 가운데 제목·표가 아닌 것)과 표 수. */
export const countBlocks = (content) => {
  const blocks = String(content || "").split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean);
  let paragraphs = 0;
  let tables = 0;
  for (const block of blocks) {
    const lines = block.split("\n");
    if (lines.every((line) => TABLE_LINE.test(line))) tables += 1;
    else if (!(lines.length === 1 && HEADING.test(lines[0]))) paragraphs += 1;
  }
  return { paragraphs, tables };
};

/**
 * 문서 답변. 웹 페이지(HTML)가 있으면 웹 문서로 읽는다(readPage). 아니면 첫 「# 제목」을 제목으로, 없으면 짧은
 * 첫 줄을, 그것도 아니면 기본 제목을 쓴다. partial은 앞서 끝이 잘려 온 웹 문서: 이번 답을 그 뒤에 붙인다.
 * @returns {{ code: string, title: string, content: string, read: string, docType?: "web", complete?: boolean } | { error: string }}
 */
export const readDocumentAnswer = (text, { partial = "" } = {}) => {
  const raw = String(text ?? "");
  if (raw.length > ANSWER_MAX) return { error: tooLongText(raw.length) };
  const code = answerCodeIn(raw);
  const body = cleanAnswer(raw);
  if (!body) return { error: "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요." };
  const fresh = pageInAnswer(body);
  const html = partial && !(fresh && PAGE_START.test(fresh.slice(0, 300))) ? joinContinuation(partial, body) : fresh;
  if (html) return readPage(code, html, Boolean(partial && html !== fresh));
  const lines = body.split("\n");
  const at = lines.findIndex((line) => /^\s*#\s+/.test(line));
  let title = "";
  let rest = lines;
  if (at >= 0 && at <= 2) {
    title = lines[at].replace(/^\s*#\s+/, "").trim();
    rest = [...lines.slice(0, at), ...lines.slice(at + 1)];
  } else if (lines[0] && lines[0].trim().length <= 60 && lines.length > 2 && !lines[1].trim()) {
    title = lines[0].trim();
    rest = lines.slice(1);
  }
  const content = rest.join("\n").trim();
  if (content.length > DOC_CONTENT_MAX) return { error: `문서가 너무 길어요(${count(content.length)}자, ${count(DOC_CONTENT_MAX)}자까지). 앱에 나눠 달라고 해 주세요.` };
  if (!content) return { error: "본문을 찾지 못했어요. 앱의 답변 전체를 복사했는지 봐 주세요." };
  const { paragraphs, tables } = countBlocks(content);
  const read = [title ? "제목" : "", `본문 ${paragraphs}문단`, tables ? `표 ${tables}개` : ""].filter(Boolean).join(" · ");
  return { code, title: (title || FALLBACK_TITLE).slice(0, DOC_TITLE_MAX), content, read };
};

/** 활동 초안에서 읽은 것: 문항 수와(퀴즈면) 정답 수. */
export const activityRead = (draft) => {
  const questions = formQuestions(Array.isArray(draft?.fields) ? draft.fields : []);
  const answers = questions.filter((field) => field?.correctAnswer !== undefined && field?.correctAnswer !== null && field?.correctAnswer !== "");
  return [draft?.title ? "제목" : "", `문항 ${questions.length}개`, answers.length ? `정답 ${answers.length}개` : ""].filter(Boolean).join(" · ");
};
