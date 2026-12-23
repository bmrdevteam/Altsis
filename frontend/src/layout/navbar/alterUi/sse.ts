import i18n from "i18n";
import { DEFAULT_LOCALE } from "i18n/locale";
import type { TAlterPlanStatus } from "./confirmationApi";
import type { TThinkingStep } from "./thinkingSteps";
import { toolStepView } from "./stepView";

export type AlterSseDone = {
  /** 고른 사용자 정의 스킬로 만든 답이면 그 스킬 id와 이름 */
  customSkill?: { id: string; name: string } | null;
  /** 학교 맥락을 실은 답(#878) */
  schoolContext?: boolean;
  /** 턴 결과 상태(계획 2단계). 답 아래 「아직 저장하지 않았어요」 줄을 그린다. */
  outcome?: import("./OutcomeLine").TTurnOutcome | null;
  draft?: any;
  review?: any;
  message?: string;
  skill?: string;
  conversationId?: string | null;
  links?: any[];
  images?: { url: string; alt?: string }[];
  /** 서버가 정리한 설정 카드 요약. 이전 서버는 필드가 없다(undefined) → 화면 값 유지 */
  setup?: any;
  scheduleProposal?: any;
  /** 되묻기 선택지(ask_user) */
  ask?: unknown;
  /** AI 작업 요청(요청문·파일). 화면은 aiTaskOf로 읽는다. */
  aiTask?: unknown;
  /** 남은 단계를 이어 한 턴이면 그 계획의 상태(#866). 기다리는 단계가 있으면 화면이 다음 단계를 잇는다. */
  plan?: TAlterPlanStatus | null;
  confirmation?: {
    id: string;
    stage: string;
    skillId?: string;
    title?: string;
    status?: string;
    expiresAt?: string;
    summary?: string;
  } | null;
};

export type AlterSseHandlers = {
  /** item은 같은 단계를 한 줄로 묶는 정보(thinkingSteps.foldStep에 넘긴다). */
  onStep: (message: string, item: TThinkingStep) => void;
  onActivity?: () => void;
  /** 서버가 턴을 시작하며 대화 id를 알려 줄 때(새 대화라도 첫 단계 전에 온다). */
  onConversation?: (conversationId: string) => void;
};

const ERROR_CODES = [
  "AI_NOT_ENABLED",
  "AI_NOT_ENABLED_FOR_SEASON",
  "AI_API_KEY_NOT_SET",
  "AI_NOT_AVAILABLE",
  "AI_EMPTY_RESPONSE",
  "AI_INVALID_JSON",
  "AI_MODEL_NOT_FOUND",
  "AI_INVALID_API_KEY",
  "AI_GENERATION_FAILED",
  "AI_REQUEST_REJECTED",
  "AI_RATE_LIMITED",
  "AI_PROVIDER_DOWN",
  "AI_CONTENT_BLOCKED",
  "AI_PERMISSION_DENIED",
  "AI_USAGE_LIMIT_EXCEEDED",
  "AI_TIMEOUT",
  "PERMISSION_DENIED",
  "LOGIN_REQUIRED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "SEASON_NOT_FOUND",
  "SEASON_REQUIRED",
  "REGISTRATION_NOT_FOUND",
  "FILE_REQUIRED",
  "LIMIT_REACHED",
  "PROVIDER_ERROR",
  "TOOL_ERROR",
  "INVALID_INPUT",
  "PLAN_CTRL_REQUIRED",
  "PLAN_SHIFT_REQUIRED",
  "ACADEMY_NOT_FOUND",
  "ACADEMY_TOKEN_LIMIT",
  "PLATFORM_KEY_LIMIT_REQUIRED",
] as const;
const errorText = (code: string) => {
  const known = ERROR_CODES.find((c) => c === code);
  return known ? i18n.t(`alter:error.${known}`) : "";
};

const HANGUL = /[가-힣]/;

/**
 * Prefer a Korean message. Otherwise map a stable code.
 * 한국어 화면은 서버 문장을 그대로 쓴다. 다른 언어 화면은 아는 코드가 함께 오면 그 코드의 사전 문구를 먼저 쓴다
 * (서버 문장은 한국어뿐이다). 코드가 없거나 모르는 코드면 서버 문장 그대로.
 */
export const friendlyAlterError = (
  data?: { code?: string; message?: string } | null,
  fallback = i18n.t("alter:error.generic")
) => {
  const message = String(data?.message || "").trim();
  const code = String(data?.code || "").trim();
  if (HANGUL.test(message)) return (i18n.language !== DEFAULT_LOCALE && errorText(code)) || message;
  return errorText(message) || errorText(code) || message || fallback;
};

const toolStep = (data: {
  label?: string;
  name?: string;
  status?: string;
  summary?: string;
  /** 서버가 정한 실행 중 문구(읽기는 "확인 중", 초안·쓰기는 "준비 중") */
  activity?: string;
  /** 서버가 정한 단계 줄 문구. 서버가 같은 문구를 생각 과정으로 저장한다(alter/core/thinkingSteps.js). */
  text?: string;
}) => {
  const text = String(data.text || "").trim();
  if (text) return text;
  // 예전 서버(text 없음)와 맞추는 규칙. 서버 toolStepText와 같다.
  const label = data.label || data.name || "도구";
  if (data.status === "running") return data.activity ? `${data.activity}…` : `${label} 조회 중…`;
  if (data.status === "done") return data.summary ? `${label}: ${data.summary}` : `${label} 완료`;
  if (data.status === "error") return data.summary ? `${label}: ${data.summary}` : `${label} 실패`;
  return "";
};

export type ParsedSse = {
  kind: "step" | "tool" | "error" | "done" | "conversation";
  step?: string;
  /** 생각 과정 줄 하나: 도구 줄은 같은 도구끼리 열쇠를 나누고, 진행 중이면 open */
  item?: TThinkingStep;
  error?: string;
  conversationId?: string | null;
  done?: AlterSseDone;
};

const parseBlock = (block: string): ParsedSse | null => {
  let eventType = "";
  let dataLine = "";
  for (const raw of block.split("\n")) {
    const line = raw.replace(/\r$/, "");
    if (!line || line.startsWith(":")) continue;
    if (line.startsWith("event: ")) eventType = line.slice(7).trim();
    else if (line.startsWith("data: ")) dataLine = line.slice(6);
  }
  if (!eventType || !dataLine) return null;
  try {
    const data = JSON.parse(dataLine);
    if (eventType === "step") {
      const step = String(data.message || "").trim();
      return { kind: "step", step, item: { text: step, ...(data.transient === true ? { transient: true } : {}) } };
    }
    if (eventType === "conversation") {
      return { kind: "conversation", conversationId: data.conversationId || null };
    }
    if (eventType === "tool") {
      const step = toolStep(data);
      const name = String(data.name || data.label || "").trim();
      const view = toolStepView(data); // 화면용 정보. 줄 글(step)은 서버 글 그대로 둔다.
      const item = { text: step, ...(name ? { key: `tool:${name}` } : {}), ...(data.status === "running" ? { open: true } : {}), ...(view ? { view } : {}) };
      return { kind: "tool", step, item };
    }
    if (eventType === "error") {
      return {
        kind: "error",
        error: friendlyAlterError(data),
        conversationId: data.conversationId,
      };
    }
    if (eventType === "done") {
      // 서버가 보낸 필드를 모두 넘기고, 아는 필드만 기본값을 채운다.
      // 필드를 하나씩 골라 옮기면 새 필드(예: 되묻기 ask)가 여기서 조용히 빠진다(2026-12-11 측정).
      return {
        kind: "done",
        done: {
          ...data,
          draft: data.draft || null,
          review: data.review || null,
          message: data.message || data.text || "",
          skill: data.skill,
          conversationId: data.conversationId || null,
          links: data.links || [],
          images: Array.isArray(data.images) ? data.images : [],
          scheduleProposal: data.scheduleProposal || null,
          confirmation: data.confirmation || null,
          customSkill: data.customSkill || null,
          setup: data.setup,
          ask: data.ask || null,
        },
      };
    }
  } catch {
    // ignore a bad data line, same as the panel used to
  }
  return null;
};

/** Complete events end with a blank line. An unfinished block stays in rest. */
export const takeSseEvents = (buffer: string) => {
  const parts = buffer.split(/\n\n/);
  const rest = parts.pop() ?? "";
  const events: ParsedSse[] = [];
  for (const block of parts) {
    const event = parseBlock(block);
    if (event) events.push(event);
  }
  return { rest, events };
};

/**
 * 답을 받기 전에 연결이 끊긴 스트림. 서버는 답을 끝내 저장할 수 있으니
 * 대화 id가 있으면 화면이 저장된 답을 찾아본다(2026-12-11 5차 측정: 서버는 답을 저장했는데 화면은 network error).
 */
export class AlterStreamCut extends Error {
  conversationId: string | null;
  cause?: unknown;
  constructor(conversationId: string | null, cause?: unknown) {
    const original = cause as { name?: string; message?: string } | undefined;
    super(original?.message || "network error");
    this.name = original?.name === "AbortError" ? "AbortError" : "AlterStreamCut";
    this.conversationId = conversationId;
    this.cause = cause;
  }
}

export const readAlterSse = async (
  response: { ok: boolean; body: ReadableStream<Uint8Array> | null },
  handlers: AlterSseHandlers
): Promise<AlterSseDone> => {
  if (!response.ok || !response.body) {
    throw new Error(i18n.t("alter:send.failed"));
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let result: AlterSseDone | null = null;
  let conversationId: string | null = null;
  let errMsg = "";
  while (true) {
    let chunk: { done: boolean; value?: Uint8Array };
    try {
      chunk = await reader.read();
    } catch (err) {
      throw new AlterStreamCut(conversationId, err);
    }
    const { done, value } = chunk;
    if (done) break;
    handlers.onActivity?.();
    buffer += decoder.decode(value, { stream: true });
    const parsed = takeSseEvents(buffer);
    buffer = parsed.rest;
    for (const event of parsed.events) {
      if (event.kind === "step" || event.kind === "tool") {
        if (event.step) handlers.onStep(event.step, event.item || { text: event.step });
      } else if (event.kind === "conversation") {
        if (event.conversationId && event.conversationId !== conversationId) {
          conversationId = event.conversationId;
          handlers.onConversation?.(conversationId);
        }
      } else if (event.kind === "error") {
        errMsg = event.error || i18n.t("alter:error.generic");
        if (event.conversationId) conversationId = event.conversationId;
      } else if (event.kind === "done" && event.done) {
        result = event.done;
      }
    }
  }
  if (errMsg) throw Object.assign(new Error(errMsg), { conversationId, serverError: true });
  // 끝 표시(done) 없이 닫힌 스트림도 끊긴 것이다. 예전에는 "응답을 생성했습니다."로 보였다.
  if (!result) throw new AlterStreamCut(conversationId);
  return result;
};
