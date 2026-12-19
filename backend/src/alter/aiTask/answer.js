/**
 * AI 작업 요청의 답변 읽기(DB 없음). 개인 AI 앱이 준 답은 모양이 조금씩 흐트러진다(표시 줄 앞뒤 인사말, 통째로 감싼
 * 코드 블록, 제목 표시 없음). 정한 모양을 요구하기보다 너그럽게 읽고, 무엇을 읽었는지 선생님께 보여 준다
 * (Formswrite처럼 붙인 답에서 문항·정답을 알아서 읽는 방식, 2026-12-19 선생님이 고른 사례).
 */
import { formQuestions } from "../../utils/formQuestions.js";
import { answerCodeIn } from "./contract.js";

export const ANSWER_MAX = 30000;
export const DOC_CONTENT_MAX = 20000;
const DOC_TITLE_MAX = 120;
export const FALLBACK_TITLE = "AI가 쓴 문서";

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
 * 문서 답변. 첫 「# 제목」을 제목으로, 없으면 짧은 첫 줄을, 그것도 아니면 기본 제목을 쓴다.
 * @returns {{ code: string, title: string, content: string, read: string } | { error: string }}
 */
export const readDocumentAnswer = (text) => {
  const raw = String(text ?? "");
  if (raw.length > ANSWER_MAX) return { error: `답변이 너무 길어요(${ANSWER_MAX.toLocaleString("ko-KR")}자까지).` };
  const code = answerCodeIn(raw);
  const body = cleanAnswer(raw);
  if (!body) return { error: "가져올 답변이 비어 있어요. 앱의 답변을 복사한 뒤 다시 눌러 주세요." };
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
  const content = rest.join("\n").trim().slice(0, DOC_CONTENT_MAX);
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
