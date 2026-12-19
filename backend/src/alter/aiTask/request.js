/**
 * AI 작업 요청의 요청문과 작성 규칙(DB 없음). 모델을 부르지 않고 코드가 짓는다.
 *
 * - 요청: 「AI 작업 요청」은 무엇을 만들지 정해지는 순간에 켠다. 「새 문서를 만들고 싶어요」 → Alter가 보기 카드로 종류를
 *   묻고 → 「글 문서」 → 주제를 묻고 → 선생님이 내용을 적는 식이라, 마지막 말만으로는 무엇을 쓸지 모른다. 그래서 Alter가
 *   되묻던 말을 거슬러 처음 요청까지 싣는다. 기준은 낱말이 아니라 화면이 기록에 남기는 표시다
 *   (alterUi/historyForSkill.ts·historyWindow.ts·draftHistory.ts): 보기 카드 표시는 늘 되물음, 초안·확인 카드 표시는
 *   끝난 일이라 멈춤, 그 밖의 Alter 말은 짧으면 되물음.
 * - 요청문은 짧게, 작성 규칙(학교 지침과 돌려줄 모양)은 따로 둔다. 공유 창이 파일을 받으면 규칙은 파일로 가고,
 *   못 받거나 복사할 때는 요청문 뒤에 붙인다(화면이 고른다).
 */
import { TAG_HEAD as CARD_MARK } from "../agent/pendingCard.js";
import { particle } from "../core/particle.js";
import { AI_TASK_KINDS, answerMark, requestMark } from "./contract.js";

const ASK_MARK = "[보인 보기]";
const DRAFT_MARK = "[작성한 ";
const EARLIER_MARK = "[이전 ";
/** 이보다 긴 Alter 말은 되물음이 아니라 답으로 본다. */
export const QUESTION_MAX = 600;
const MAX_HOPS = 4;
const QUOTE_MAX = 300;
export const ASK_MAX = 2000;
export const TITLE_MAX = 40;

const textOf = (value) => (typeof value === "string" ? value.trim() : "");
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
  const lines = [textOf(message)];
  const said = [textOf(message)];
  const rows = Array.isArray(history) ? history : [];
  let i = rows.length - 1;
  for (let hop = 0; hop < MAX_HOPS && i >= 1; hop += 1) {
    const asked = rows[i];
    const before = rows[i - 1];
    if (asked?.role !== "assistant" || before?.role !== "user" || !isAsking(asked.content)) break;
    const userSaid = textOf(before.content);
    if (!userSaid) break;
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

const DOC_SHAPE = (code) => [
  `- 답변 첫 줄에 ${answerMark(code)} 을 그대로 적어 주세요.`,
  "- 둘째 줄에 「# 문서 제목」을 적고, 그 아래에 본문을 마크다운으로 써 주세요(소제목 ##, 목록 -, 표 | 칸 |).",
  "- 웹 문서(HTML)를 부탁받았거나 「지금 문서」가 HTML이면, <!doctype html>부터 </html>까지 온전한 HTML 하나를 ```html 블록으로 주세요(마크다운 제목 줄 없이).",
  "- 인사말이나 설명 없이 문서만 주세요.",
];

const ACTIVITY_SHAPE = (code) => [
  `- 답변 첫 줄에 ${answerMark(code)} 을 그대로 적고, 그 아래에 JSON 하나를 \`\`\`json 블록으로 주세요.`,
  '- 모양: {"title": "활동 제목", "description": "한두 문장", "fields": [{"label": "문항", "type": "radio", "options": [보기 글들], "required": true}], "settings": {"quizMode": false}}',
  "- type: text(짧은 답), textarea(긴 답), radio(하나 고르기), checkbox(여럿 고르기), select, number, date, file, rating, scale, content(안내 글, content 칸에 마크다운).",
  '- 퀴즈면 settings.quizMode를 true로 하고 문항마다 correctAnswer(보기 글 그대로)와 points를 넣어 주세요.',
];

const REVISE_LINE = "- 함께 보낸 지금 내용을 고친 전체를 돌려주세요. 바꾼 부분만 주지 말고 전체를 주세요.";
const NAME_LINE = "- 학생 이름과 번호는 가려서 보냈어요. 가린 자리에 이름을 지어 넣지 마세요.";

/**
 * 작성 규칙(파일 「작성 규칙.txt」 또는 요청문 뒤).
 * @param {{ kind: "document"|"activity", code: string, guidelines?: string, revise?: boolean }} p
 */
export const rulesText = ({ kind, code, guidelines = "", revise = false }) => {
  const shape = kind === "activity" ? ACTIVITY_SHAPE(code) : DOC_SHAPE(code);
  const school = textOf(guidelines) || "따로 정한 지침이 없어요. 학교에서 쓰는 글답게 공손하고 분명하게 써 주세요.";
  return [
    `# 작성 규칙 (${requestMark(code)})`,
    "",
    "## 학교 지침",
    school,
    "",
    "## 돌려주는 모양",
    ...shape,
    ...(revise ? [REVISE_LINE] : []),
    NAME_LINE,
  ].join("\n");
};

/**
 * 짧은 요청문. 규칙·지금 내용은 파일로 따로 가거나 화면이 뒤에 붙인다.
 * @param {{ kind: string, code: string, lines: string[], revise?: { title?: string } | null }} p
 */
export const requestText = ({ kind, code, lines, revise = null }) => {
  const label = AI_TASK_KINDS[kind]?.label || "문서";
  const head = revise
    ? `${requestMark(code)} 「${oneLine(revise.title) || label}」 ${label}${particle(label, "을/를")} 고쳐 주세요.`
    : `${requestMark(code)} ${label} 초안을 부탁해요.`;
  const body = lines.map((line) => (line.startsWith("(") ? `  ${line}` : `- ${line}`)).join("\n");
  const clipped = body.length <= ASK_MAX ? body : `${body.slice(0, ASK_MAX - 1)}…`;
  return [
    head,
    "",
    revise ? "고칠 것" : "요청",
    clipped,
    "",
    `「작성 규칙」을 지키고, 답변 첫 줄에 ${answerMark(code)} 표시를 먼저 적어 주세요.`,
  ].join("\n");
};
