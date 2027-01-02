/**
 * Alter 대화의 말풍선 한 개(ChatMessage)와, 서버에 저장된 메시지를 그 모양으로 바꾸는 규칙.
 * 대화를 열 때와 끊긴 턴의 답을 찾을 때 같은 규칙을 쓴다(AlterPanel에서 나눔).
 */
import type { TAlterSkillId } from "contexts/alterContext";
import type { AlterConfirmationCard } from "./confirmationCard";
import { askCardOf, type TAlterAskCard } from "./askCard";
import { customSkillLabel, type TAlterCustomSkillLabel } from "./customSkillPick";
import { scheduleProposalState, type TScheduleProposal } from "./scheduleProposal";
import type { TTurnOutcome } from "./OutcomeLine";
import type { TAlterSetup } from "./setupCard";
import type { TAlterGuideLink } from "./normalizeGuideLinks";
import type { TAlterDocumentReviewResult, TAlterDraftResult } from "./types";
import { storedThinking, type TThinkingStep } from "./ThinkingLine";
import { storedStepViews } from "./stepView";
import type { TLocalNotice } from "./localNotice";
import { aiTaskOf, postAiTaskAnswer, type TAiTask, type TAiTaskAnswer } from "./aiTask";

export type TAlterAttachment = {
  kind: "text" | "image";
  name: string;
  text?: string;
  key?: string;
  mimeType?: string;
  previewUrl?: string;
  uploading?: boolean;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** 화면이 넣은 로컬 안내의 종류와 값. 있으면 말풍선은 화면 언어로 그리고, 기록(content)은 한국어 그대로다. 서버에 저장하지 않는다. */
  notice?: TLocalNotice[];
  skill?: string;
  draft?: TAlterDraftResult | null;
  review?: TAlterDocumentReviewResult | null;
  links?: TAlterGuideLink[];
  images?: { url: string; alt?: string; key?: string }[];
  scheduleProposal?: TScheduleProposal | null;
  scheduleSaved?: boolean;
  confirmation?: AlterConfirmationCard | null;
  scheduleDismissed?: boolean;
  /** 에이전트가 되묻는 선택지(ask_user). 뒤에 사용자 메시지가 오면 답한 것으로 본다. */
  ask?: TAlterAskCard | null;
  /** 이 일을 하는 화면으로 옮겨 가라는 답(서버 openScreenTurn). 방금 받은 답에만 있고 저장하지 않는다. */
  open?: TOpenScreen | null;
  /** 고른 사용자 정의 스킬로 만든 답이면 말풍선에 「에이전트」 대신 그 이름을 보인다. */
  customSkill?: TAlterCustomSkillLabel | null;
  /** 학교 관리자가 정한 학교 맥락을 실은 답(#878). 말풍선에 짧은 표시를 단다. 턴 결과 상태(outcome)로 「아직 저장 전」 줄을 그린다. */
  schoolContext?: boolean; outcome?: TTurnOutcome | null;
  /** 답과 함께 온 추천 글. 이 답이 마지막 말이면 빈 입력 칸에 흐리게 보인다(nextAsk.ts). */
  nextAsk?: string;
  /** 이 답에 쓴 Alt(토큰 단위). 예전 답과 멈춘 답에는 없다. */
  altTokens?: number;
  createdAt?: string;
  /** 전송 직후 말풍선에 바로 보이는 첨부(미리보기) */
  attachments?: TAlterAttachment[];
  /** AI 작업 요청 카드(alterUi/aiTask.ts). 「AI 작업 요청」을 켜고 보낸 턴의 답에만 있다. */
  aiTask?: TAiTask | null;
  /** 설정 카드로 시작한 요청이면 그 설정 요약 (user 메시지에만, 서버 저장) */
  setup?: TAlterSetup | null;
  /** 이 답을 만들며 거친 단계(사고 과정). 접힌 한 줄로 보이고 누르면 펼친다. 서버가 답과 함께 저장한다. */
  thinking?: string[];
  /** 본문이 확인 카드 결과 글일 때 서버가 준 종류와 값(줄마다 하나). 다른 언어 화면만 쓴다(localNotice.shownContent). */
  contentSay?: { key?: unknown; params?: unknown; more?: unknown; check?: unknown }[];
  /** 이번에 스트림으로 받은 단계 줄의 화면용 정보(도구 id·상태). 화면에만 있고 저장하지 않는다(stepView.ts). */
  stepViews?: TThinkingStep[];
  /** 보내기 실패 말풍선. 다시 시도할 때 같은 모드·글로 다시 보낸다. 대화 기록(history)에는 넣지 않는다. files: 함께 보낸 첨부(없으면 사진이 빠진 채 다시 갔다). */
  failure?: { skill: TAlterSkillId; text: string; userMsgId: string; files?: TAlterAttachment[]; stopped?: boolean; /** 멈추거나 끊기기 전까지 쓴 글 */ said?: string };
  /** 방금 받은 답. said: 쓰는 동안 이미 보인 앞부분(없으면 처음부터 펼친다). 화면에만 있고 저장하지 않는다. */
  arrived?: { said: string; at: number };
};

/** 옮겨 갈 화면(path·pageType)과 거기서 켤 스킬, 들고 갈 요청(없으면 빈 글) */
export type TOpenScreen = { path: string; pageType: string; skill: string; ask: string };

/** 서버에 저장된 메시지 한 줄. 대화를 열 때와 끊긴 턴의 답을 찾을 때 같은 모양으로 바꾼다. */
export type StoredAlterRow = {
  _id: string;
  role: "user" | "assistant";
  content: string;
  skill?: string;
  review?: any;
  draft?: any;
  confirmation?: ChatMessage["confirmation"];
  customSkill?: unknown;
  schoolContext?: boolean; outcome?: TTurnOutcome | null;
  nextAsk?: string;
  altTokens?: number;
  scheduleProposal?: unknown;
  ask?: unknown;
  aiTask?: unknown;
  links?: TAlterGuideLink[];
  /** 생각 과정 단계 줄. 예전 답에는 없다. */
  thinking?: string[];
  /** 줄 옆에 저장된 화면용 정보(서버 thinkingViews). 옛 답에는 없다. */
  thinkingViews?: unknown;
  /** 본문이 확인 카드 결과 글일 때 그 종류와 값(서버 contentI18n) */
  contentI18n?: { key?: unknown; params?: unknown }[];
  createdAt?: string;
  setup?: TAlterSetup | null;
  attachments?: Array<{
    kind: "text" | "image";
    name?: string;
    key?: string;
    mimeType?: string;
    previewUrl?: string;
  }>;
};

export const storedRowToMessage = (m: StoredAlterRow): ChatMessage => {
  const attachments = (m.attachments || []).map((a) => ({
    kind: a.kind,
    name: a.name || "첨부",
    key: a.key,
    mimeType: a.mimeType,
    previewUrl: a.previewUrl,
  }));
  // 첨부가 있으면 `[첨부: 이름]`만 있는 본문은 말풍선에서 숨김
  const raw = m.content || "";
  const attachOnly =
    attachments.length > 0 &&
    raw
      .replace(/\[첨부:\s*[^\]]+\]/g, "")
      .replace(/\s+/g, "")
      .length === 0;
  return {
    id: m._id,
    role: m.role,
    content: attachOnly ? "" : raw,
    skill: m.skill,
    review: m.review || null,
    draft: m.draft || null,
    links: m.links,
    confirmation: m.confirmation || null,
    ask: askCardOf(m.ask),
    aiTask: m.role === "assistant" ? aiTaskOf(m.aiTask) : null,
    customSkill: customSkillLabel(m.customSkill),
    schoolContext: m.schoolContext === true, outcome: m.outcome || null,
    nextAsk: m.nextAsk,
    altTokens: m.altTokens,
    ...scheduleProposalState(m.scheduleProposal),
    createdAt: m.createdAt,
    // 다시 열어도 "생각 과정 n단계"가 남게 저장본을 되살린다.
    ...(m.role === "assistant" && Array.isArray(m.contentI18n) ? { contentSay: m.contentI18n } : {}),
    thinking: m.role === "assistant" ? storedThinking(m.thinking) : undefined,
    // 서버가 줄 옆에 저장한 화면용 정보(도구 id·상태·종류). 다른 언어 화면이 줄을 그 언어로 그린다. 옛 답에는 없다.
    ...(m.role === "assistant" && storedStepViews(m.thinkingViews) ? { stepViews: storedStepViews(m.thinkingViews) } : {}),
    attachments: attachments.length > 0 ? attachments : undefined,
    // 이전 메시지에는 필드가 없다 → null
    setup: m.role === "user" ? m.setup || null : null,
  };
};

/**
 * 「답변 가져오기」 결과를 대화에 넣는다: 서버가 남긴 두 말을 붙이고, 다 받았으면 요청 카드를 「받았어요」로.
 * 끝이 잘려 온 웹 문서(answered: false)면 카드는 그대로 두어 이어 받은 답을 다시 가져올 수 있게 한다.
 */
export const withAiTaskAnswer = (prev: ChatMessage[], messageId: string, data: { messages?: StoredAlterRow[]; answered?: boolean }): ChatMessage[] => {
  const answeredAt = data.answered === false ? undefined : new Date().toISOString();
  return [
    ...prev.map((m) => (answeredAt && m.aiTask && (m.aiTask.messageId || m.id) === messageId ? { ...m, aiTask: { ...m.aiTask, answeredAt } } : m)),
    ...(data.messages || []).map(storedRowToMessage),
  ];
};

/** 「답변 가져오기」(카드 단추·채팅에 붙인 답 모두): 서버에 보내고 받은 말을 대화에 넣는다. 실패는 던진다. */
export const aiTaskAnswerTaker =
  (base: string, setMessages: (fn: (prev: ChatMessage[]) => ChatMessage[]) => void, setConversationId: (id: string) => void) =>
  async (messageId: string, answer: string | TAiTaskAnswer) => {
    const data = await postAiTaskAnswer(base, messageId, answer);
    if (data.conversationId) setConversationId(data.conversationId);
    setMessages((prev) => withAiTaskAnswer(prev, messageId, data));
  };
