/**
 * 문서 편집 화면에 열린 문서(화면이 보낸 openDoc)를 에이전트의 「문서」 스킬에 넘긴다(2026-12-29 화면 시험).
 *
 * 왜: 에이전트가 부른 document-draft는 열린 글을 받지 못해 새로 쓰기만 했고, 스타일을 바꾸는 도구가 없어 「글은 두고 스타일만
 * 바꿔 줘」에 디자인 탭으로 가라는 안내로 끝났다. 같은 말이 「문서」 스킬을 고르면 되는 일이었다.
 */
import { canRestyle } from "../../../services/aiDrafts/skills/document/restyle.js";

/** 화면 문맥에서 열린 문서를 꺼낸다. 비어 있으면 null */
export const openDocumentOf = (context) => {
  const { title, content } = context?.openDoc ?? {};
  return typeof content === "string" && content.trim() ? { title: String(title || ""), content } : null;
};

/** 문서 초안이면 열린 글을 다듬기의 바탕으로 싣는다(활동 초안의 activityEditor와 같다). 편집기의 글이 바탕이므로 앞 초안의 칸(docBase)은 뺀다. */
export const withOpenDocument = (skillId, ctx) =>
  skillId === "document-draft" && ctx?.openDocument
    ? { ...ctx, pageContext: { ...ctx.pageContext, writeMode: "refine", docBase: null, currentTitle: ctx.openDocument.title, currentContent: ctx.openDocument.content } }
    : ctx;

/** 편집 화면에 스타일을 바꿀 수 있는 글이 열려 있는가 */
export const holdsRestylable = (ctx) => Boolean(ctx?.openDocument && canRestyle(ctx.docDesign?.outline ?? ctx.openDocument.content));

/**
 * 계획 호출에 주는 사실(agent/agentPlan.js). 계획은 사용자 말만 읽어, 스타일을 바꾸라는 말에 글쓰기 도구만 골랐다. 그 턴에는 스킬이
 * 없어 「스타일은 제가 바꿀 수 없습니다」로 끝났다(2026-12-29 화면 시험, 두 번 모두).
 */
export const RESTYLE_PLAN_LINE =
  "편집 화면에 문서가 열려 있습니다. 그 문서의 스타일·디자인·색·분위기를 다른 것으로 바꾸라는 말은 use_skill 한 단계입니다. 스타일을 유지하면서 글을 쓰거나 고치라는 말은 여기에 들지 않습니다.";

/** 스타일을 바꿀 수 있는 글이 열린 턴의 안내(agent/turnNotes/notes.js). [[번호]] 안내(openDesign.js) 뒤에 실린다. */
export const restyleNote = (ctx) =>
  holdsRestylable(ctx)
    ? "편집 화면에 문서가 열려 있고, 그 문서의 스타일도 바꿀 수 있습니다([[번호]] 안내는 글을 쓸 때의 것입니다). 글은 두고 스타일·디자인·색·분위기만 바꾸라는 말이면 못 한다거나 화면 쓰는 법으로 답하지 말고 use_skill skillId document-draft를 부르세요(request에 사용자 말 그대로). 열린 글은 서버가 넘깁니다. 스타일 이름을 모르는 말(「파스텔」)도 어울리는 것을 스킬이 고릅니다."
    : "";
