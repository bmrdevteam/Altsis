import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import { KIND_LABEL, type TAiTaskKind } from "./aiTask";
import { koreanScreen, sayText, type TSay } from "./say";

/** 에이전트가 되묻는 선택지 카드(ask_user). 대화 안에 문장 + 작은 선택지로 보인다. */
export type TAlterAskCard = {
  id?: string;
  question: string;
  /**
   * 고르는 데 필요한 사실 한 줄(서버 ask_user가 붙임: 후보 수, 지금 설정 값). 보기 위에 보인다.
   * 전에는 이 값을 버려 "후보가 17명이라 6명만 보기로 보입니다"가 화면에 나오지 않았다(#796).
   */
  facts?: string;
  /** 시스템(도구)이 만든 카드의 질문·사실 줄 종류(서버 core/say.js). Alter가 지은 카드에는 없고, 그 글은 그대로 보인다. */
  i18n?: { question?: TSay; facts?: TSay };
  /** ref: 보기가 가리키는 대상 id. 화면에 보이지 않고, 다음 턴 기록에만 남는다(#772). */
  options: { label: string; description?: string; ref?: string; skill?: string }[];
  multiple?: boolean;
  allowText?: boolean;
  /** "알아서 정해 줘" 버튼을 함께 보인다(서버 core/decideForMe.js). */
  decideForMe?: boolean;
  /** 계획 카드의 「AI 작업 요청」으로 맡길 결과물(서버 agent/agentPlan.js planAiTaskKind). 없으면 단추가 없다. */
  aiTask?: TAiTaskKind;
  /** 계획 카드 줄(서버 agent/agentPlan.js planRows, 시안 「에이전트 계획」): 할 일·자리·자료. 있으면 질문 글 대신 이 줄을 보인다. */
  plan?: { task: string; place?: string; sources?: string };
};

/** 서버 core/decideForMe.js와 같은 글자. 누르면 이 말을 보내고, 그 턴은 다시 묻지 않는다. */
export const DECIDE_FOR_ME_LABEL = "알아서 정해 줘";
export const DECIDE_FOR_ME_TEXT = "알아서 정해 주세요";
/** 단추에 보일 이름. 한국어 화면은 서버와 같은 글자 그대로, 다른 언어 화면만 사전. 누르면 보내는 말(TEXT)은 그대로다. */
export const decideForMeName = () => (i18n.language === DEFAULT_LOCALE ? DECIDE_FOR_ME_LABEL : i18n.t("alter:ask.decideForMe"));

const planRowsOf = (value: unknown): { plan?: TAlterAskCard["plan"] } => {
  const row = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const clip = (v: unknown, max: number) => String(v || "").replace(/\s+/g, " ").trim().slice(0, max);
  const task = clip(row.task, 60);
  if (!task) return {};
  const place = clip(row.place, 40);
  const sources = clip(row.sources, 40);
  return { plan: { task, ...(place ? { place } : {}), ...(sources ? { sources } : {}) } };
};

/** 카드의 질문·사실 줄. 한국어 화면과 Alter가 지은 카드는 글 그대로, 시스템이 만든 카드는 다른 언어 화면에서 그 종류의 글로. */
export const askQuestionText = (card: Pick<TAlterAskCard, "question" | "i18n">) => (koreanScreen() ? card.question : sayText(card.i18n?.question) || card.question);
export const askFactsText = (card: Pick<TAlterAskCard, "facts" | "i18n">) => (koreanScreen() ? card.facts || "" : sayText(card.i18n?.facts) || card.facts || "");

/** 서버가 준 값을 카드 모양으로 확인한다. 모양이 틀리면 카드를 보이지 않는다. */
export const askCardOf = (value: unknown): TAlterAskCard | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const question = String(raw.question || "").trim();
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((item) => {
      const row = (item || {}) as Record<string, unknown>;
      const label = String(row.label || "").trim();
      const description = String(row.description || "").trim();
      const ref = String(row.ref || "").trim();
      // 챗봇 넘김 카드의 스킬 칩 보기(서버 routes/alterTurnSkill.js screenSkillOffer): 누르면 그 칩의 계획 카드를 띄운다.
      const skill = /^[a-z][a-z-]{1,40}$/.test(String(row.skill || "")) ? String(row.skill) : "";
      return label
        ? { label, ...(description ? { description } : {}), ...(ref ? { ref } : {}), ...(skill ? { skill } : {}) }
        : null;
    })
    .filter((item): item is { label: string; description?: string; ref?: string; skill?: string } => !!item)
    .slice(0, 6);
  // 보기 하나도 카드가 된다(응답 초안의 「견본으로 먼저 써 줘」, 챗봇의 「에이전트로」).
  if (!question || options.length < 1) return null;
  const facts = String(raw.facts || "").replace(/\s+/g, " ").trim().slice(0, 300);
  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    question,
    ...(facts ? { facts } : {}),
    ...(raw.i18n && typeof raw.i18n === "object" ? { i18n: raw.i18n as TAlterAskCard["i18n"] } : {}),
    options,
    multiple: raw.multiple === true,
    allowText: raw.allowText !== false,
    ...(raw.decideForMe === true ? { decideForMe: true } : {}),
    ...(typeof raw.aiTask === "string" && Object.hasOwn(KIND_LABEL, raw.aiTask) ? { aiTask: raw.aiTask as TAiTaskKind } : {}),
    ...planRowsOf(raw.plan),
  };
};

/** 고른 답을 사용자 메시지 한 줄로 만든다. 아무것도 없으면 빈 문자열. */
export const askAnswerText = (selected: string[], text: string): string => {
  const picked = selected.map((s) => s.trim()).filter(Boolean);
  const extra = text.trim();
  if (!picked.length) return extra;
  return extra ? `${picked.join(", ")} — ${extra}` : picked.join(", ");
};

/**
 * 되묻기 카드가 보인 보기를 모델 기록에 남길 한 줄. 사용자가 고른 답은 보기 이름만 오므로, 보기마다 가리킨
 * 대상(ref)을 함께 적어 둬야 다음 턴이 그 대상을 다시 찾지 않는다(#772: 고른 "댓글이 달린 글"을 제목으로 재검색).
 */
export const askHistoryLine = (ask: TAlterAskCard | null | undefined): string => {
  if (!ask?.options?.length) return "";
  const items = ask.options.map((o) => (o.ref ? `${o.label}(ref ${o.ref})` : o.label));
  return `[보인 보기] ${items.join(" / ")}`;
};

/** 이 답 메시지 바로 앞의 사용자 말(넘김 카드의 스킬 칩 보기를 누르면 그 말로 계획 카드를 띄운다). */
export const askedBefore = (messages: { id: string; role: string; content?: string }[], messageId: string): string => {
  const at = messages.findIndex((m) => m.id === messageId);
  for (let i = at - 1; i >= 0; i -= 1) if (messages[i].role === "user") return String(messages[i].content || "").trim();
  return "";
};
