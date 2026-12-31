/**
 * AI 작업 요청의 요청문과 작성 규칙(DB 없음). 모델을 부르지 않고 코드가 짓는다.
 *
 * - 요청: 「AI 작업 요청」은 무엇을 만들지 정해지는 순간에 켠다. 「새 문서를 만들고 싶어요」 → Alter가 보기 카드로 종류를
 *   묻고 → 「글 문서」 → 주제를 묻고 → 선생님이 내용을 적는 식이라, 마지막 말만으로는 무엇을 쓸지 모른다. 그래서 Alter가
 *   되묻던 말을 거슬러 처음 요청까지 싣는다. 기준은 낱말이 아니라 화면이 기록에 남기는 표시다
 *   (alterUi/historyForSkill.ts·historyWindow.ts·draftHistory.ts): 보기 카드 표시는 늘 되물음, 초안·확인 카드 표시는
 *   끝난 일이라 멈춤, 그 밖의 Alter 말은 짧으면 되물음.
 * - 할 일·자료·학교 지침·돌려줄 모양은 묶음 칸으로만 넘기고, 글 하나로 짓는 것은 bundle.js다(2026-12-20 1a).
 */
import { TAG_HEAD as CARD_MARK } from "../agent/pendingCard.js";
import { particle } from "../core/particle.js";
import { AI_TASK_KINDS } from "./contract.js";

const ASK_MARK = "[보인 보기]";
const DRAFT_MARK = "[작성한 ";
const EARLIER_MARK = "[이전 ";
/** 이보다 긴 Alter 말은 되물음이 아니라 답으로 본다. */
export const QUESTION_MAX = 600;
const MAX_HOPS = 4;
const QUOTE_MAX = 300;
export const TITLE_MAX = 40;

const textOf = (value) => (typeof value === "string" ? value.trim() : "");

/**
 * 「답변 가져오기」가 대화에 남기는 사용자 줄(routes/alterAiTaskHandlers.js). 선생님이 한 말이 아니라 끝난 일의 표시다.
 * 2026-12-22 #DPNVR: 받은 초안을 다시 맡기자 이 줄이 「선생님 요청」과 카드 제목에 실렸다.
 */
export const IMPORT_ANSWER = "AI 작업 답변 가져오기";
export const IMPORT_IMAGE = "AI 작업 그림 가져오기";
export const importLine = ({ image = false, length = 0 } = {}) => (image ? IMPORT_IMAGE : `${IMPORT_ANSWER} (${Number(length || 0).toLocaleString("ko-KR")}자)`);
export const isImportLine = (content) => [IMPORT_ANSWER, IMPORT_IMAGE].some((head) => textOf(content).startsWith(head));
const oneLine = (value) => textOf(value).replace(/\s+/g, " ");

/** 기록 줄 하나가 아직 일을 정하는 중인 Alter의 되물음인가. */
export const isAsking = (content) => {
  const text = textOf(content);
  if (!text || text.includes(DRAFT_MARK) || text.includes(CARD_MARK) || text.startsWith(EARLIER_MARK)) return false;
  return text.includes(ASK_MARK) || text.length <= QUESTION_MAX;
};

const quoteAsk = (content) => {
  const text = oneLine(textOf(content).split(ASK_MARK).join("보기:"));
  return text.length <= QUOTE_MAX ? text : `${text.slice(0, QUOTE_MAX - 1)}…`;
};

/**
 * 이번 말과, Alter가 되묻던 말을 거슬러 처음 요청까지.
 * @returns {{ lines: string[], said: string[] }} lines는 요청문에 싣는 줄, said는 선생님이 한 말만
 */
export const askFromConversation = (message, history) => {
  const own = isImportLine(message) ? "" : textOf(message);
  const lines = [own];
  const said = [own];
  const rows = Array.isArray(history) ? history : [];
  let i = rows.length - 1;
  for (let hop = 0; hop < MAX_HOPS && i >= 1; hop += 1) {
    const asked = rows[i];
    const before = rows[i - 1];
    if (asked?.role !== "assistant" || before?.role !== "user" || !isAsking(asked.content)) break;
    const userSaid = textOf(before.content);
    if (!userSaid || isImportLine(userSaid)) break; // 받은 답 표시 앞은 끝난 일이다
    lines.unshift(userSaid, `(Alter가 물음: ${quoteAsk(asked.content)})`);
    said.unshift(userSaid);
    i -= 2;
  }
  return { lines: lines.filter(Boolean), said: said.filter(Boolean) };
};

/** 카드에 보일 짧은 제목: 선생님 말 가운데 가장 긴 줄(보기 하나만 고른 짧은 답보다 처음 요청이 낫다). */
export const taskTitle = (said, fallback = "") => {
  const best = [...said].sort((a, b) => b.length - a.length)[0] || fallback;
  const line = oneLine(best);
  return line.length <= TITLE_MAX ? line : `${line.slice(0, TITLE_MAX - 1)}…`;
};

/** 문서 답의 모양, 한 줄에 하나(답변 첫 줄 표시는 묶음이 앞에 넣는다). */
const DOC_SHAPE = `둘째 줄에 「# 문서 제목」을 적고, 그 아래에 본문을 마크다운으로 써 주세요(소제목 ##, 목록 -, 표 | 칸 |).
웹 문서(HTML)를 부탁받았거나 「지금 문서」가 HTML이면, <!doctype html>부터 </html>까지 온전한 HTML 하나를 \`\`\`html 블록으로 주세요(마크다운 제목 줄 없이).
인사말이나 설명 없이 문서만 주세요.`;

const ACTIVITY_SHAPE = `그 아래에 JSON 하나를 \`\`\`json 블록으로 주세요.
모양: {"title": "활동 제목", "description": "한두 문장", "fields": [{"label": "문항", "type": "radio", "options": [보기 글들], "required": true}], "settings": {"quizMode": false}}
type은 다음 값 가운데 하나를 그대로 적어 주세요: text(짧은 답), textarea(긴 답), radio(하나 고르기), checkbox(여럿 고르기), select, number, date, file, rating, scale, content(안내 글, content 칸에 마크다운).
퀴즈면 settings.quizMode를 true로 하고 문항마다 correctAnswer(보기 글 그대로)와 points를 넣어 주세요.`;

const REVISE_LINE = "함께 보낸 「지금 문서」·「지금 활동」을 고친 전체를 돌려주세요. 바꾼 부분만 주지 말고 전체를 주세요.";
/** 사람 가림(people.js) 안내. 가렸다고 단정하지 않고, 별칭을 그대로 두라고만 한다. */
export const NAME_LINE = "「학생1」·「교사1」·「사람1」처럼 적힌 이름과 「[이메일1]」·「[연락처1]」처럼 적힌 연락처는 학교가 바꿔 둔 것이에요. 그대로 두고, 새로 지어 넣지 마세요.";

/**
 * 문서·활동 요청의 묶음 칸(조립은 bundle.js). 할 일은 선생님 말(되묻기를 거슬러 올라간 줄), 자료는 말과 화면.
 * @param {{ kind: "document"|"activity", lines: string[], revise?: { title?: string } | null, extra?: Array<{ label: string, text: string }>, guidelines?: string }} p
 *   extra: 함께 싣는 자료(화면 자료, 지금 내용, 첨부). 큰 것은 부르는 쪽이 파일로 따로 보낸다.
 */
export const readerParts = ({ kind, lines, revise = null, extra = [], guidelines = "" }) => {
  const label = AI_TASK_KINDS[kind]?.label || "문서";
  const title = revise
    ? `「${oneLine(revise.title) || label}」 ${label}${particle(label, "을/를")} 고쳐 주세요.`
    : `${label} 초안을 부탁해요.`;
  const said = lines.map((line) => (line.startsWith("(") ? `  ${line}` : `- ${line}`)).join("\n");
  return {
    title,
    task: revise
      ? `「자료」의 「선생님 말」대로 함께 보낸 지금 ${label}${particle(label, "을/를")} 고쳐 주세요.`
      : `「자료」의 「선생님 말」대로 ${label} 초안을 써 주세요.`,
    material: [{ label: "선생님 말", text: said }, ...extra.filter(Boolean)],
    guidelines,
    shape: [kind === "activity" ? ACTIVITY_SHAPE : DOC_SHAPE, revise ? REVISE_LINE : "", NAME_LINE].filter(Boolean).join("\n"),
  };
};
