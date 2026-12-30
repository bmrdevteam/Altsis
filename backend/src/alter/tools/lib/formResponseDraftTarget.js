/**
 * 응답 초안(form-response-draft)이 일할 자리를 서버가 정한다(dispatch 문맥 단계).
 *
 * 응답 초안은 이미 있는 양식(결재 기안·신청서 등)의 응답 화면이 보낸 칸(fields)과 지금 응답으로 쓴다.
 * 예전에는 칸이 없는 화면(양식 목록, 활동 편집 화면, 에이전트 대화)에서도 규칙이 이 스킬로 바로 넘겨
 * 실행기가 "작성할 응답 필드가 없습니다."로 끝났고, 사용자는 내부 오류 문구만 봤다(#830).
 * 활동 편집 화면에서는 기안 요청이 활동(양식) 초안으로 가서 양식의 칸을 바꾸는 초안이 나왔다(#829).
 *
 * 그래서 칸이 있는 응답 화면이면 그대로 쓰고, 아니면 실행하지 않고 "응답은 그 양식의 응답 화면에서 쓴다,
 * find_my_form으로 바로가기를 준다"는 사실을 모델 고리에 넘긴다(바로가기에 원래 요청이 실려 이어진다).
 * 응답 화면에 바로가기로 와서 이어 쓴 요청은 앞 말의 사진(영수증 등)을 같이 읽는다.
 */

import { carriedImagesApply } from "../../core/turnImages.js";
import { say } from "../../core/say.js";
import { filingFormsLine } from "./filingForms.js";
import { FILING_ASK_TAIL, FILING_NEEDS_MATERIAL, filingMaterialGap, filingNeedsJudge, filingSlotNames, materialAddsContent } from "./filingAsk.js";
import { pageFactsAsk } from "../../../services/alterDocResponseFacts.js";
import { answeredRequest } from "../../../services/alterFormResponseAsk.js";

const hasFields = (page) => Array.isArray(page?.fields) && page.fields.length > 0;

const imagesOf = (list) => (Array.isArray(list) ? list : []).filter((one) => one?.kind === "image" && one?.key);

/** 이번 말에 사진이 없으면 앞 말의 사진(서버가 대화에서 다시 찾은 것)을 응답 초안의 자료로 넣는다. */
const withCarriedImages = (page, message) => {
  if (imagesOf(page.attachments).length) return page;
  const carried = imagesOf(page.carriedImages);
  if (!carried.length || !carriedImagesApply(message)) return page;
  const attachments = [
    ...(Array.isArray(page.attachments) ? page.attachments : []),
    ...carried.map(({ carried: _carried, ...one }) => one),
  ];
  return { ...page, attachments };
};

export const RESPONSE_SCREEN_UNREAD =
  "이 응답 화면의 양식 칸을 읽지 못해 응답 초안을 만들지 않았습니다. 화면을 새로 고친 뒤 다시 요청해 달라고 안내하세요.";

export const ACTIVITY_EDITOR_FILING =
  "지금 화면은 활동(양식) 편집 화면입니다. 기안·신청서 같은 응답은 양식의 칸을 바꾸는 일이 아니라 그 활동의 응답 화면에서 씁니다. " +
  "새 활동이나 양식 초안을 만들지 말고, 아래 「낼 양식」이 있으면 submit_form_response로 바로 내고, 없으면 find_my_form에 지금 활동 이름을 넣어 응답 화면 바로가기를 주세요(바로가기를 누르면 요청이 입력란에 이어지고, 첨부한 사진도 함께 읽습니다).";

export const OFF_SCREEN_FILING =
  "응답 초안은 그 양식의 응답 화면에서 씁니다. 지금 화면에는 응답할 양식이 열려 있지 않습니다. " +
  "아래 「낼 양식」이 있으면 submit_form_response 확인 카드로 바로 내고, 없으면 find_my_form으로 요청에 나온 양식 이름을 찾아 응답 화면 바로가기를 주세요(바로가기를 누르면 요청이 입력란에 이어집니다). 내부 오류처럼 말하지 마세요.";

/**
 * registerDispatchContext("form-response-draft", ...)로 쓴다.
 * @returns {null | { ctx: object } | { stop: string }}
 */
export const resolveFormResponseDraftContext = ({ ctx = {}, request = "", hints = {} } = {}) => {
  const page = ctx.pageContext && typeof ctx.pageContext === "object" ? ctx.pageContext : {};
  if (page.pageType === "form-response") {
    if (!hasFields(page)) return { stop: RESPONSE_SCREEN_UNREAD };
    const message = String(ctx.userMessage ?? ctx.message ?? request ?? "");
    const next = withCarriedImages(page, message);
    const answered = String(ctx.priorAnswer || "").includes(FILING_ASK_TAIL);
    // 기안문 칸이 요구하는 날짜·금액이 말에 없으면 모델을 부르기 전에 묻는다(#2291, services/alterDocResponseFacts.js).
    // 양식 칸이 사실을 말하지 않는 기안(「결재 시스템」 같은 빈 본문)은 모델이 use_skill missing에 적은 사실을 묻는다(#2291 재검증).
    // 모델이 빠진 사실을 짚었으면 그것을 묻는다(「진료일」「금액」). 재료 되묻기(「무엇을, 왜, 언제·얼마나」)보다 구체적이다.
    // 양식 이름만 말했으면 금액 하나가 아니라 채울 칸을 모두 묻는다: 한 번만 물으므로 금액만 답하면 품명·수량이 빈칸으로 남는다(2026-12-27 rg-filing-bare-ask).
    const said = `${message}\n${hints?.material || ""}`;
    const facts = answered ? null : pageFactsAsk(next, said, hints?.missing, filingNeedsJudge({ page: next }) && !materialAddsContent(said, next) ? filingSlotNames(next) : []);
    if (facts && hints?.missing?.length) return { stop: facts.text, ask: facts.ask };
    // 칸에 넣을 내용이 하나도 없으면 빈 초안을 만들지 않고 채울 칸을 묻는다(filingAsk.js, 2026-12-18 6.32 Alt 빈 기안).
    const gap = filingMaterialGap({ page: next, material: hints?.material, priorAnswer: ctx.priorAnswer });
    if (gap) return gap;
    if (facts) return { stop: facts.text, ask: facts.ask };
    // 규칙이 바로 넘긴 턴(material 없음)인데 화면에 재료가 없으면 모델이 사용자 말을 보고 material로 다시 부르게 한다.
    if (hints?.material === undefined && filingNeedsJudge({ page: next, priorAnswer: ctx.priorAnswer })) return { stop: FILING_NEEDS_MATERIAL };
    // 앞 답이 되묻기였으면 초안 실행기가 다시 묻지 않고, 답만 온 말은 처음 요청과 합쳐 쓴다(alterFormResponseAsk.js).
    if (!answered) return next === page ? null : { ctx: { ...ctx, pageContext: next } };
    const merged = answeredRequest(ctx.taskRequest, request);
    return { ctx: { ...ctx, pageContext: { ...next, askAnswered: true } }, ...(merged !== request ? { request: merged } : {}) };
  }
  if (page.pageType === "activity" && (page.formId || page.activityEditor)) return { stop: ACTIVITY_EDITOR_FILING };
  return { stop: OFF_SCREEN_FILING };
};

/** 등록용: 화면 밖이면 낼 수 있는 양식(결재 칸 포함)을 코드가 세어 안내 뒤에 붙인다(#1159 44R). */
export const resolveFormResponseDraftWithForms = async (args = {}) => {
  const out = resolveFormResponseDraftContext(args);
  if (out?.stop !== OFF_SCREEN_FILING) return out;
  return { stop: OFF_SCREEN_FILING + (await filingFormsLine(args.ctx)) };
};

/** 대화에 올린 파일 가운데 이 응답의 파일 칸에 넣을 수 있는 것(화면이 알린다, 화면 formFileAttach.ts formFileNames). */
const formFilesOf = (page) => (page?.pageType === "form-response" && Array.isArray(page.formFiles) ? page.formFiles : []).map((one) => String(one || "").slice(0, 80)).filter(Boolean).slice(0, 3);

/**
 * 모델이 파일을 넣어 달라는 말로 읽었으면(use_skill files) 화면에 넣으라고 알린다. 파일만 넣는 일이면 초안 없이 턴을 끝낸다.
 * 「첨부는 안 들어갔어요」에 앞에서 올린 파일을 두고 직접 올리라고 답했다(2026-12-30).
 * @returns {null | { summary: string, endWith: string, readOnly: true }}
 */
export const putFormFilesTurn = (ctx = {}, input = {}) => {
  if (input.skillId !== "form-response-draft" || input.files !== true || !formFilesOf(ctx.pageContext).length) return null;
  if (ctx.turnFacts) ctx.turnFacts.formFiles = true;
  if (String(input.material || "").trim()) return null;
  const { text } = say("say.turn.filesOnly");
  return { summary: text, endWith: text, readOnly: true };
};

/**
 * 응답 작성 화면의 에이전트 턴 안내(#868 재검증). 응답 초안 모드에서는 「결재자와 회람은 ○○ 선생님으로 지정해 줘」를
 * 해냈지만, 에이전트 모드에서는 같은 말에 「지정할 수 있는 도구가 없다」고 답했다. 그 말에 기안·작성 같은 낱말이 없어
 * 규칙이 응답 초안으로 넘기지 않았고, use_skill 설명에도 결재자·회람이 없었다. 화면이 응답 화면이고 칸이 왔으면
 * 그 응답의 칸을 채우거나 바꾸는 일은 응답 초안이라는 사실을 말로 주지 않고 화면으로 준다.
 */
const filesNote = (names) =>
  names.length
    ? ` 이 대화에 올린 파일(${names.join(", ")})은 아직 이 응답의 파일 칸에 없습니다. 넣어 달라거나 첨부가 빠졌다는 말이면 use_skill에 files true를 주세요. 그러면 화면이 넣습니다. 파일을 넣을 수 없다거나 직접 올리라고 답하지 마세요.`
    : "";
export const formResponseScreenNote = (pageContext) => {
  const page = pageContext && typeof pageContext === "object" ? pageContext : {};
  if (page.pageType !== "form-response" || (!hasFields(page) && !formFilesOf(page).length)) return ""; // 파일 칸만 있는 양식도 파일은 넣는다
  const title = String(page.formTitle || page.title || page.label || "").trim().slice(0, 60);
  return (
    `지금 화면은 양식${title ? ` 「${title}」` : ""}의 응답 작성 화면입니다. 이 응답의 칸(제목·본문·결재자·회람·첨부 등)을 채우거나 바꾸라는 요청은 ` +
    "use_skill skillId form-response-draft(request에 사용자 말 그대로, material에 사용자가 준 내용만)로 화면에 넣을 응답 초안을 만드세요. 넣을 내용이 없으면 material을 비우면 채울 칸을 코드가 묻습니다. 꼭 들어가야 하는데 사용자 말에 없는 사실(날짜·금액·대상 등)은 지어내지 말고 missing에 적으세요. 할 도구가 없다고 답하지 마세요. 제출은 선생님이 화면에서 합니다." +
    filesNote(formFilesOf(page))
  );
};
