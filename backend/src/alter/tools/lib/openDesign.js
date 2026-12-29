/**
 * 이번 턴의 문서가 따를 디자인(2026-12-27 양식 디자인). 어느 문서의 디자인을 쓸지와 언제 입힐지를 여기 한 곳에서 정하고,
 * 나누고 되쓰는 일은 services/docDesign이 한다. 모델에게는 색과 표의 HTML 대신 번호 붙은 글만 보인다.
 *
 * 디자인이 오는 곳: 편집 화면에 열린 문서(ctx.docDesign), 이 대화에서 디자인을 입혀 준 앞 문서(pageContext.priorDressed),
 * 학교 템플릿(turnFacts.templateDesign, lib/docTemplate.js).
 */
import { comesFromDesign, comesFromText, dress, readDesign, takeMarks, wantsPlain, withoutMarks } from "../../../services/docDesign/index.js";
import { mapDocs } from "../../core/draftBundle.js";
import { maskSensitiveText } from "../../core/safety.js";

/** 넘으면 디자인을 읽지 않는다. 그림을 글 안에 넣은 문서가 턴을 붙들지 않게 */
const DESIGN_MAX = 400000;
const mask = (text) => maskSensitiveText(text).text;

export const designOf = (content) => (typeof content === "string" && content.length <= DESIGN_MAX ? readDesign(content, { mask }) : null);

const BODY = "본문";
/**
 * 화면이 보낸 문맥에서 열린 문서의 디자인을 읽고, 화면 데이터의 본문을 번호 붙은 글로 바꾼다. 원문은 여기까지만 온다.
 * @returns {{ page: object, design: object|null }}
 */
export const readOpenDesign = (context = {}) => {
  const { openDoc, ...page } = context;
  const design = designOf(openDoc?.content);
  const [first, ...rest] = page.chatSnapshot?.items ?? [];
  if (!design || typeof first?.fields?.[BODY] !== "string") return { page, design };
  const item = { ...first, fields: { ...first.fields, [BODY]: design.outline } };
  return { page: { ...page, chatSnapshot: { ...page.chatSnapshot, isPartial: false, items: [item, ...rest] } }, design };
};

const PLAIN_RULE = "사용자가 디자인 없는 글이나 전혀 다른 꼴을 바랐으면 본문을 [[0]]으로 시작하고 다른 번호는 적지 않습니다.";
export const MARK_RULE =
  "덩어리 앞의 [[번호]]는 그 덩어리의 디자인(표 모양·색·제목 꾸밈)입니다. write_document 본문에 덩어리마다 같은 [[번호]]를 적고 글만 새로 쓰면 코드가 원래 디자인을 그대로 입힙니다. 표는 같은 꼴의 | 줄로 쓰고 줄은 늘리거나 줄여도 되며, 칸 안의 줄바꿈은 <br>입니다. 덩어리를 더할 때는 닮은 덩어리의 번호를 다시 쓰고, 필요 없는 덩어리는 뺍니다. 제목의 번호는 코드가 매깁니다. 색이나 HTML은 쓰지 말고, 답에는 [[번호]]를 적지 마세요.";

/** 편집 화면에 꾸민 문서가 열린 턴의 안내(agent/turnNotes/notes.js) */
export const openDesignNote = (ctx) =>
  ctx?.docDesign
    ? `편집 화면에 디자인이 있는 문서가 열려 있고, 화면 데이터의 본문에 [[번호]]가 붙어 있습니다. ${MARK_RULE} 문서를 써 달라는 말이면 이 디자인으로 쓰는 것이 기본입니다. ${PLAIN_RULE}`
    : "";

/**
 * 이 글에 입힐 디자인. 없으면 null
 * 차례: 모델이 적은 번호 → 이 대화에서 디자인을 입힌 앞 문서를 고친 글 → 꾸밈 없는 앞 문서를 고친 글(입히지 않음) → 열린 문서나 템플릿.
 * @param {{ ctx: object, facts?: object, content: string, marks?: Map<string, number> }} turn
 */
const chooseDesign = ({ ctx, facts, content, marks = new Map() }) => {
  if (wantsPlain(marks)) return null;
  const shown = ctx?.docDesign ?? facts?.templateDesign ?? null;
  if (shown && marks.size) return shown;
  const prior = designOf(ctx?.pageContext?.priorDressed);
  if (prior && comesFromDesign(prior, content)) return prior;
  return comesFromText(ctx?.priorDoc?.content, content) ? null : shown;
};

/** 도구가 받은 본문에서 번호를 떼고 이번 턴에 적어 둔다. 뒤의 검토가 고친 글에도 이 번호를 쓴다. */
export const keepMarks = (ctx, written) => {
  const { content, marks } = takeMarks(written);
  if (ctx?.turnFacts && marks.size) ctx.turnFacts.docMarks = wantsPlain(marks) ? marks : new Map([...(ctx.turnFacts.docMarks ?? []), ...marks]);
  return { content, marked: marks.size > 0 };
};

/** 꾸민 문서를 열어 두고 번호 없이 새로 썼으면 한 번 돌려보낸다. 번호가 없으면 어느 덩어리의 디자인인지 짐작할 수밖에 없다. */
export const marksFirst = (ctx, content, marked) => {
  if (marked || !ctx?.docDesign || !ctx.turnFacts || ctx.turnFacts.marksAsked) return null;
  if (comesFromDesign(ctx.docDesign, content) || comesFromText(ctx.priorDoc?.content, content)) return null;
  ctx.turnFacts.marksAsked = true;
  const note = `디자인이 있는 문서가 열려 있는데 본문에 [[번호]]가 없습니다. ${MARK_RULE} 같은 내용을 열린 문서의 덩어리에 맞춰 번호와 함께 다시 부르세요. ${PLAIN_RULE}`;
  return { summary: note, error: note, redo: true, display: "양식의 디자인에 맞추는 중" };
};

/** 도구 결과에 붙일 사실. 답이 디자인을 지켰는지 짐작하지 않게 한다. */
export const designFact = (ctx, content) =>
  chooseDesign({ ctx, facts: ctx?.turnFacts, content, marks: ctx?.turnFacts?.docMarks })
    ? " 원래 문서의 디자인(표·색·제목 꾸밈)은 코드가 그대로 입혔습니다. 사용자가 디자인을 빼 달라고 했으면 본문을 [[0]]으로 시작해 다시 부르세요."
    : "";

/**
 * 디자인까지 정해서 온 초안인가. 「문서」 스킬이 새 스타일을 입혔거나(doc), 열린 문서를 다듬으며 디자인을 뺀 글이다.
 * 여기에 열린 문서의 옛 디자인을 다시 입히면 카드 이름만 새 스타일이고 색은 그대로였다(2026-12-29 화면 시험).
 */
const designSettled = (draft) => Boolean(draft.doc) || (draft.writeMode === "refine" && !draft.dressed);

const dressDraft = (draft, { ctx, facts }) => {
  if (draft?.kind !== "document" || draft.docType === "web" || typeof draft.content !== "string" || designSettled(draft)) return draft;
  const { content, marks: own } = takeMarks(draft.content);
  const marks = new Map([...(facts?.docMarks ?? []), ...own]);
  const design = chooseDesign({ ctx, facts, content, marks });
  const worn = design ? dress(design, content, marks) : null;
  return { ...draft, content, ...(worn?.dressed ? { dressed: worn.content } : {}) };
};

/**
 * 턴의 결과에 디자인을 입힌다(agent/runAlterAgent.js). 검토와 다듬기가 모두 끝난 글에 한 번만 한다.
 * 초안의 content는 읽고 고치기 쉬운 글로 남고, 화면은 dressed를 그린다.
 * @returns {{ text: string, draft: object|null }}
 */
export const wearDesign = ({ text, draft }, turn) => ({
  text: turn.ctx?.docDesign ? withoutMarks(text) : text,
  draft: draft ? mapDocs(draft, (doc) => dressDraft(doc, turn)) : null,
});
