import { TAlterSkillId } from "contexts/alterContext";
import { isDraftPrepSkill } from "./draftUi";
import { MERGED_INTO_AGENT, isLockedChip } from "./visibleSkillChips";
import { isHandoffAsk } from "./askCard";

export type ResolveSendSkillArgs = {
  selectedSkill: TAlterSkillId;
  pageType?: string;
  text: string;
  hasSourceAttachments?: boolean;
  /** @deprecated 학교 업무 칩은 에이전트로 합쳤다. 받기만 하고 쓰지 않는다. */
  schoolWorkAllowed?: boolean;
};

const wantsSyllabusDraftText = (text: string) =>
  /계획서.*(초안|작성)/.test(text) ||
  /(초안|작성).*계획서/.test(text) ||
  /\/(계획서|syllabus[-_]?draft)/i.test(text) ||
  /^(점검|리뷰|피드백|다시\s*점검)/.test(text) ||
  /계획서.*(점검|리뷰)/.test(text) ||
  /\/(점검|review)/i.test(text);

const wantsEvalDraftText = (text: string) =>
  /평가.*(초안|작성)/.test(text) ||
  /(초안|작성).*평가/.test(text) ||
  /\/(평가|evaluation[-_]?draft)/i.test(text);

const wantsArchiveDraftText = (text: string) =>
  /기록.*(초안|작성)/.test(text) ||
  /(초안|작성).*기록/.test(text) ||
  /행동특성|종합의견/.test(text) ||
  /\/(기록|archive[-_]?draft)/i.test(text);

const wantsDocumentDraftText = (text: string) =>
  /문서.*(초안|작성|다듬)/.test(text) ||
  /(초안|작성|다듬).*문서/.test(text) ||
  /매뉴얼|회의록|공지문/.test(text) ||
  /\/(문서|document[-_]?draft)/i.test(text);

/** 「문서 점검」이 읽을 글이 있는 화면 */
export const reviewsDocument = (pageType?: string) => pageType === "docs" || pageType === "document" || pageType === "site";

const wantsDocumentReviewText = (text: string) =>
  /문서.*(점검|검토|리뷰|피드백)/.test(text) ||
  /(점검|검토|리뷰|피드백).*문서/.test(text) ||
  /생활기록부.*(점검|검토|리뷰)/.test(text) ||
  /^(점검|검토|리뷰|피드백)/.test(text) ||
  /\/(문서[-_]?점검|document[-_]?review|점검|검토|review)/i.test(text);

/** 응답「초안 작성」의도만. 「작성한 응답에 대해…」피드백은 제외 */
/**
 * 「조퇴 기안 써 줘」「이 영수증으로 결재 양식 작성해 줘」처럼 이미 있는 양식에 낼 글을 쓰는 말.
 * 서버 skills/intent.js isFilingRequest와 같은 기준이다(#829: 응답 화면에서 이 말이 양식 설계로 갔다).
 */
const wantsFilingText = (text: string) =>
  !/(양식|서식)\s*(을|를)?\s*(새로\s*)?(만들|설계|디자인)/.test(text) &&
  /(기안|신청서|결재|조퇴|결석|외출|조퇴서|사유서|체험학습|결석계|응답\s*(을|를)?\s*제출)/.test(text) &&
  /(작성|써|쓰|올려|제출|내\s*(려|고|야|줘|주))/.test(text);

const wantsFormResponseDraftText = (text: string) =>
  wantsFilingText(text) ||
  /\/(응답|form[-_]?response[-_]?draft)/i.test(text) ||
  /기안문.*(초안|작성|다듬)/.test(text) ||
  /응답\s*(을|를)?\s*(초안|작성|다듬|채우|채워)/.test(text) ||
  /(초안|다듬)\s*.*응답/.test(text);

const wantsActivityDraftText = (text: string) =>
  /활동.*(초안|작성|다듬|양식)/.test(text) ||
  /(초안|작성|다듬).*활동/.test(text) ||
  /\/(활동|activity[-_]?draft)/i.test(text);

const wantsFormDraftText = (text: string) =>
  /\/(양식|form[-_]?draft)/i.test(text) ||
  /(시간표|출력)\s*양식/.test(text) ||
  /강의계획서\s*양식/.test(text) ||
  (/양식.*(초안|작성|다듬)/.test(text) && !/활동/.test(text));

const explicitDraftSkill = (
  text: string,
  pageType: string | undefined,
  hasSourceAttachments: boolean
): TAlterSkillId | null => {
  if (wantsEvalDraftText(text) && pageType === "evaluation") {
    return "evaluation-draft";
  }
  if (wantsArchiveDraftText(text) && pageType === "archive") {
    return "archive-draft";
  }
  if (
    wantsDocumentReviewText(text) &&
    reviewsDocument(pageType)
  ) {
    return "document-review";
  }
  if (wantsDocumentDraftText(text) && pageType === "document") {
    return "document-draft";
  }
  if (wantsFormResponseDraftText(text) && pageType === "form-response") {
    return "form-response-draft";
  }
  if (wantsActivityDraftText(text) && pageType === "activity") {
    return "activity-draft";
  }
  if (wantsFormDraftText(text) && pageType === "form-editor") {
    return "form-draft";
  }
  if (/채점/.test(text) && pageType === "assessment-grade") {
    return "assessment-grade";
  }
  if (
    (wantsSyllabusDraftText(text) || hasSourceAttachments) &&
    pageType === "syllabus-edit"
  ) {
    return "syllabus-draft";
  }
  return null;
};

/** 초안을 쓰거나 고치라는 말. 이런 말이 있으면 물음 꼴이어도 초안 지시로 본다. */
const DRAFT_VERB_RE =
  /(써|쓰|작성|초안|다듬|고쳐|고치|바꿔|바꾸|채워|채우|만들|점검|검토|반영|저장|추가|넣어|넣|지워|빼|줄여|늘려|요약해|정리해)/;
/** 묻는 말: 「알려줘」「뭐야」「있어?」, 물음표. */
const QUESTION_RE =
  /(\?|？|알려\s*(?:줘|주세요|주실래요|줄래)|뭐(?:야|예요|에요|지|니)|무엇인가요|있(?:어|나요|니|는지|을까)|없(?:어|나요|니|는지)|어때|어떤가요|몇\s*(?:명|번|개|회|일|시)|누구|언제|어디|왜)/;

/**
 * 작성·점검 칩이 골라져 있어도, 초안을 쓰라는 말 없이 묻기만 하면 대화(에이전트)로 답한다. 평가 화면에서
 * 출결을 물었더니 평가 초안 5명을 만들고 질문에는 답하지 않았다(#776). 칩은 그대로 두어 다음 지시는 초안으로 간다.
 */
export const asksInsteadOfDrafting = (text: string): boolean => {
  const t = String(text || "").trim();
  if (!t || t.startsWith("/")) return false;
  if (DRAFT_VERB_RE.test(t)) return false;
  return QUESTION_RE.test(t);
};

/**
 * 초안을 쓰기 전에 되물은 스킬. 그 답은 같은 스킬이 이어받는다: 서버가 처음 요청과 합쳐 바로 쓴다(routes/alterTurnSkill.js turnMessage).
 * 답을 에이전트로 보내면 처음 요청과 화면 설정을 잃고, 발표처럼 그 화면에서만 되는 초안은 끝내 만들지 못했다(2026-12-26).
 * 스킬이 못 하는 일을 에이전트로 넘기는 카드는 되물음이 아니다: 그 답을 같은 스킬로 보내면 거절한 스킬이 다시 받는다.
 */
export const askingSkill = (last?: { role: string; skill?: string; ask?: unknown } | null): TAlterSkillId | null =>
  last?.role === "assistant" && last.ask && !isHandoffAsk(last.ask) && isDraftPrepSkill(last.skill as TAlterSkillId) ? (last.skill as TAlterSkillId) : null;

// 활동 복사 말(backend/src/alter/skills/screenDraft.js COPY_ASKS와 같은 낱말, 정규식 대신 낱말 #870).
const COPY_ASKS = ["복사해", "복사하", "복사를", "복사좀", "복제해", "복제하", "복제를", "사본만들", "사본을만들", "사본하나"];

/**
 * 활동을 복사·복제하라는 말. 활동 초안으로 받으면 초안이 열린 원본에 들어가 원본 제목이 복사본 이름으로 바뀐다(#1423).
 * 작성·점검 칩이 골라져 있어도 대화로 보내, 대화가 복제 카드(copy_activity)로 처리한다. 「복사하지 말고」는 복사가 아니다.
 */
export const copiesActivity = (text: string): boolean => {
  const t = String(text || "").replace(/\s+/g, "").split("하지말").join("");
  return COPY_ASKS.some((word) => t.includes(word));
};

/**
 * 전송 시 실행할 Alter 스킬.
 * 챗봇 칩에서는 메시지·화면과 관계없이 승격하지 않는다.
 */
export const resolveSendSkill = ({
  selectedSkill,
  pageType,
  text,
  hasSourceAttachments = false,
}: ResolveSendSkillArgs): TAlterSkillId => {
  // 챗봇은 승격하지 않는다. 일을 시키는 말이면 서버가 「에이전트로」 단추를 낸다.
  if (selectedSkill === "chat") return "chat";
  // 검색·학교 업무 모드는 에이전트로 합쳤다. 예전 대화에서 되살린 값도 에이전트로 보낸다.
  if (selectedSkill === "agent" || MERGED_INTO_AGENT.includes(selectedSkill)) return "agent";
  // A chosen draft chip stays on that skill even when the page does not match.
  if (isLockedChip(selectedSkill))
    return asksInsteadOfDrafting(text) ||
      (selectedSkill === "activity-draft" && copiesActivity(text))
      ? "agent"
      : selectedSkill;

  const upgraded = explicitDraftSkill(text, pageType, hasSourceAttachments);
  if (upgraded === "activity-draft" && copiesActivity(text)) return "agent";
  if (upgraded) return upgraded;

  if (selectedSkill === "syllabus-draft" && pageType === "syllabus-edit") {
    return "syllabus-draft";
  }
  if (
    selectedSkill === "document-review" &&
    reviewsDocument(pageType)
  ) {
    return "document-review";
  }
  if (selectedSkill === "document-draft" && pageType === "document") {
    return "document-draft";
  }
  if (
    selectedSkill === "form-response-draft" &&
    pageType === "form-response"
  ) {
    return "form-response-draft";
  }
  if (selectedSkill === "activity-draft" && pageType === "activity") {
    return "activity-draft";
  }
  if (selectedSkill === "form-draft" && pageType === "form-editor") {
    return "form-draft";
  }
  if (
    selectedSkill === "assessment-grade" &&
    pageType === "assessment-grade"
  ) {
    return "assessment-grade";
  }
  if (selectedSkill === "evaluation-draft" && pageType === "evaluation") {
    return "evaluation-draft";
  }
  if (selectedSkill === "archive-draft" && pageType === "archive") {
    return "archive-draft";
  }
  return "agent";
};
