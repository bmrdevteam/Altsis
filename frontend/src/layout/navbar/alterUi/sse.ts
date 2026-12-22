import type { TAlterPlanStatus } from "./confirmationApi";
import type { TThinkingStep } from "./thinkingSteps";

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

const ERROR_TEXT: Record<string, string> = {
  AI_NOT_ENABLED: "AI 기능이 활성화되지 않았습니다.",
  AI_NOT_ENABLED_FOR_SEASON: "이 학기에서 AI 기능이 활성화되지 않았습니다.",
  AI_API_KEY_NOT_SET: "AI API 키가 설정되지 않았습니다.",
  AI_NOT_AVAILABLE: "AI 기능을 사용할 수 없습니다.",
  AI_EMPTY_RESPONSE: "AI가 빈 응답을 반환했습니다. 모델 설정을 확인하거나 다시 시도해주세요.",
  AI_INVALID_JSON: "AI 응답 형식이 올바르지 않습니다. 다시 시도해 주세요.",
  AI_MODEL_NOT_FOUND: "AI 모델을 찾을 수 없습니다. 모델 설정을 확인해주세요.",
  AI_INVALID_API_KEY: "AI API 키가 유효하지 않습니다. 설정을 확인해주세요.",
  AI_GENERATION_FAILED: "AI 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.",
  AI_REQUEST_REJECTED: "AI 모델이 이 요청을 받지 않았습니다. 다시 해도 같을 수 있어, 학원 AI 모델을 바꾸거나 관리자에게 알려 주세요.",
  AI_RATE_LIMITED: "AI 제공자의 사용 한도에 걸렸습니다. 잠시 후 다시 시도해 주세요.",
  AI_PROVIDER_DOWN: "AI 제공자 쪽에서 오류가 났습니다. 잠시 후 다시 시도해 주세요.",
  AI_CONTENT_BLOCKED: "안전 정책에 의해 응답이 차단되었습니다.",
  AI_PERMISSION_DENIED: "AI 사용 권한이 없습니다.",
  AI_USAGE_LIMIT_EXCEEDED: "오늘 AI 사용량(Alt) 한도를 초과했습니다. 관리자에게 문의해 주세요.",
  AI_TIMEOUT: "응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.",
  PERMISSION_DENIED: "권한이 없습니다.",
  LOGIN_REQUIRED: "로그인이 필요합니다. 다시 로그인해 주세요.",
  UNAUTHENTICATED: "로그인이 필요합니다. 다시 로그인해 주세요.",
  FORBIDDEN: "권한이 없습니다.",
  NOT_FOUND: "찾을 수 없습니다.",
  SEASON_NOT_FOUND: "학기를 찾을 수 없습니다.",
  SEASON_REQUIRED: "학기가 필요합니다.",
  REGISTRATION_NOT_FOUND: "학기 등록을 찾을 수 없습니다.",
  FILE_REQUIRED: "파일이 필요합니다.",
  LIMIT_REACHED: "한도에 도달했습니다.",
  PROVIDER_ERROR: "AI 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.",
  TOOL_ERROR: "도구 실행에 실패했습니다.",
  INVALID_INPUT: "입력값을 확인해 주세요.",
  PLAN_CTRL_REQUIRED: "CTRL 플랜이 꺼져 있어 AI를 사용할 수 없습니다.",
  PLAN_SHIFT_REQUIRED: "SHIFT 플랜이 꺼져 있어 이 기능을 사용할 수 없습니다.",
  ACADEMY_NOT_FOUND: "아카데미를 찾을 수 없습니다.",
  ACADEMY_TOKEN_LIMIT: "아카데미 이번 달 AI 토큰 한도에 도달했습니다. 소유자에게 한도 상향을 요청하세요.",
  PLATFORM_KEY_LIMIT_REQUIRED: "이 아카데미의 월 AI 한도가 정해지지 않아 AI를 쓸 수 없습니다. 소유자에게 한도 설정을 요청하세요.",
};

const HANGUL = /[가-힣]/;

/** Prefer a Korean message. Otherwise map a stable code. */
export const friendlyAlterError = (
  data?: { code?: string; message?: string } | null,
  fallback = "AI 처리 중 오류가 발생했습니다."
) => {
  const message = String(data?.message || "").trim();
  if (HANGUL.test(message)) return message;
  const code = String(data?.code || "").trim();
  return ERROR_TEXT[message] || ERROR_TEXT[code] || message || fallback;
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
      const item = { text: step, ...(name ? { key: `tool:${name}` } : {}), ...(data.status === "running" ? { open: true } : {}) };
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
    throw new Error("AI 요청에 실패했습니다.");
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
        errMsg = event.error || "AI 처리 중 오류가 발생했습니다.";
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
