/**
 * 열린 편집기가 초안 종류를 정한다(#814).
 * 활동 편집 화면에서 "설문에 문항 추가"를 양식(form-draft)으로 만들면 카드의 「양식에 반영」이
 * 넣을 곳이 없어 아무 일도 하지 않았다. 화면의 편집기가 받는 초안 스킬로 바꾼다.
 */

import { formMeansActivity } from "../core/formScreen.js";
import { settledExcerpt } from "../core/givenMaterial.js";

export const DOCUMENT_ELSEWHERE =
  "문서 초안을 만들지 않았습니다. 이 스킬은 문서 편집 화면의 본문을 채울 때만 쓰고, 앞 대화를 읽지 못합니다. 문서는 write_document에 제목과 본문을 써서 만드세요. 앞에서 정한 내용(날짜·장소·표·역할)을 그대로 본문에 넣으세요.";

/** 문서 편집 화면의 초안에 앞 대화를 자료로 넘긴다(#2857). 실행기는 이번 말만 받아, 앞에서 정리한 내용이 빠졌다. */
export const withConversation = (skillId, ctx = {}, talk = "") => {
  const text = String(talk || "").trim();
  if (skillId !== "document-draft" || !text) return ctx;
  const page = ctx.pageContext || {};
  return { ...ctx, pageContext: { ...page, sourceText: [page.sourceText, `[앞 대화]\n${text}`].filter(Boolean).join("\n\n") } };
};
export const talkOf = (input) => settledExcerpt({ history: input?.history });

/**
 * 화면 편집기 → 그 편집기가 받는 초안 스킬, 그리고 그 스킬로 바꿔 읽을 초안 스킬.
 * 양식 편집 화면에서 "활동 만들어 줘"는 보드에 새로 만드는 일이라 바꾸지 않는다(activity-draft가 create_activity로 보냄).
 */
const EDITOR_DRAFT = { activity: { own: "activity-draft", swaps: ["form-draft"] } };

/**
 * 보드 화면(활동 목록·문서 탭 등)에서 「질문 2개짜리 새 양식 만들어 줘」는 보드에 만드는 활동이다. 관리자 양식(시간표 틀)
 * 초안으로 가면 「시간표 초안」 카드가 나왔다(#1194 재검증, 보드 문서 탭). 「양식」은 화면이 정한다(core/formScreen.js).
 * @param {{ skillId?: string, request?: string }} input use_skill 입력(또는 { skillId })
 * @param {{ pageType?: string } | null} pageContext
 * @param {string} [message] 사용자 말(관리자 양식을 분명히 말했는지 본다)
 */
export const screenDraftSkill = (input = {}, pageContext = null, message = "") => {
  // 응답 칩을 고른 턴(에이전트가 재료를 옮겨 맡음)의 문서 초안은 그 응답의 문서 칸 초안이다(#2407: 일반 문서 카드로 나옴).
  if (pageContext?.pickedSkill === "form-response-draft" && input?.skillId === "document-draft") return { ...input, skillId: "form-response-draft" };
  if (input?.skillId === "form-draft" && formMeansActivity(pageContext, message || input.request)) return { ...input, skillId: "activity-draft" };
  const editor = EDITOR_DRAFT[String(pageContext?.pageType || "")];
  if (!editor || !editor.swaps.includes(input?.skillId)) return input;
  return { ...input, skillId: editor.own };
};


// 활동 편집 화면에서 「…활동을 '…'이라는 이름으로 복사해 줘」를 활동 초안으로 만들면, 초안이 열린 원본 편집기에 들어가
// 원본 제목이 복사본 이름으로 바뀐 채 저장을 기다렸다(#1423). 복사는 새 활동을 만드는 일이라 복제 카드(copy_activity)로 보낸다.
// 「복사본에서만 순서를 바꿔」 같은 말은 복사하라는 말이 아니므로 동사꼴만 본다(정규식 대신 낱말, #870).
const COPY_ASKS = ["복사해", "복사하", "복사를", "복사좀", "복제해", "복제하", "복제를", "사본만들", "사본을만들", "사본하나"];

/** 활동 초안을 부른 요청이 실은 활동 복사인가. */
export const copiesInsteadOfDraft = (skillId, said = "") => {
  if (skillId !== "activity-draft") return false;
  // 「복사하지 말고」는 복사하라는 말이 아니다.
  const text = String(said || "").replace(/\s+/g, "").split("하지말").join("");
  return COPY_ASKS.some((word) => text.includes(word));
};

export const COPY_IS_TOOL =
  "활동 복사는 활동 초안으로 하지 않습니다(초안은 열린 원본에 들어가 원본이 바뀝니다). copy_activity로 복제 카드를 만드세요(사용자가 정한 복사본 이름은 name에 그대로). 복사본의 문항 순서·제목 같은 고치기는 복제 카드를 누른 뒤 그 복사본 이름으로 edit_activity를 부르고, 열린 원본은 바꾸지 마세요.";

const questionKey = (field) => JSON.stringify([String(field?.type || ""), String(field?.label ?? field?.title ?? "").trim(), field?.options ?? null]);

/**
 * 활동 초안이 문항은 그대로 두고 제목·설명만 바꿨는가(#1222 46R ③).
 * 활동 화면 초안은 화면 「저장」을 누르기 전에는 저장되지 않는데, 설명만 바꾼 초안을 넣고 「바꿨습니다」로 답했다.
 * 제목·설명은 확인 카드(edit_activity)로 저장한다(#1744 draftsOnScreen과 같은 규칙). 문항 모양이 조금이라도 다르면 초안 그대로 둔다.
 */
export const keepsQuestions = (page, draft) => {
  const now = Array.isArray(page?.currentFields) ? page.currentFields : [];
  const next = Array.isArray(draft?.fields) ? draft.fields : null;
  if (draft?.kind !== "activity" || page?.writeMode !== "refine" || !next || next.length !== now.length) return false;
  if (!next.every((field, index) => questionKey(field) === questionKey(now[index]))) return false;
  return String(draft.title ?? "") !== String(page.currentTitle ?? "") || String(draft.description ?? "") !== String(page.currentDescription ?? "");
};
