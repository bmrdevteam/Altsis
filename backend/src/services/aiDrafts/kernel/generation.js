/**
 * 생성 호출 도우미: 토큰 합산, 제공자 오류 변환, 진행 표시가 있는 스트림 생성.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AI_ERRORS } from "../../aiPromptPolicy.js";
import { generateTextStream } from "../../aiProvider.js";
import { withAlterSafety } from "../../aiAlterPublic.js";

export const mergeTokenUsage = (a, b) => {
  if (!b) return a || null;
  if (!a) return { ...b };
  return {
    promptTokens: (a.promptTokens || 0) + (b.promptTokens || 0),
    candidatesTokens: (a.candidatesTokens || 0) + (b.candidatesTokens || 0),
    thoughtsTokens: (a.thoughtsTokens || 0) + (b.thoughtsTokens || 0),
    totalTokens: (a.totalTokens || 0) + (b.totalTokens || 0),
  };
};

/**
 * 제공자 오류 → 오류 종류. 거절(400)·한도(429)·제공자 오류(5xx)가 모두 「잠시 후 다시」 한 가지로 나가
 * 화면과 사용 기록 어디에도 까닭이 남지 않았다(#2480). 거절은 다시 해도 같으니 다시 하라고 하지 않는다.
 */
export const mapProviderError = (err) => {
  const status = Number(err?.status) || 0;
  if (err?.code === "AI_TIMEOUT" || status === 504) return AI_ERRORS.GENERATION_FAILED;
  if (status === 404) return AI_ERRORS.MODEL_NOT_FOUND;
  if (status === 401 || status === 403) return AI_ERRORS.INVALID_API_KEY;
  if (status === 400 || status === 422) return AI_ERRORS.REQUEST_REJECTED;
  if (status === 429) return AI_ERRORS.RATE_LIMITED;
  if (status >= 500) return AI_ERRORS.PROVIDER_DOWN;
  return AI_ERRORS.GENERATION_FAILED;
};

export const runEvaluationGeneration = async ({
  provider,
  apiKey,
  modelName,
  profile,
  systemInstruction,
  messages,
  onEvent,
  progressLabel,
}) => {
  const emit = typeof onEvent === "function" ? onEvent : () => {};
  let lastEmit = Date.now();
  let chars = 0;
  const heartbeat = setInterval(() => {
    emit("step", {
      message: `${progressLabel} (대기 중… ${Math.round(
        (Date.now() - lastEmit) / 1000
      )}초)`,
    });
  }, 8000);
  try {
    const result = await generateTextStream(
      {
        provider,
        apiKey,
        model: modelName,
        systemInstruction: withAlterSafety(systemInstruction),
        messages,
        temperature: profile.temperature,
        maxTokens: profile.maxTokens,
      },
      (delta) => {
        chars += String(delta || "").length;
        const now = Date.now();
        if (now - lastEmit >= 4000) {
          emit("step", {
            message: `${progressLabel} (${chars}자 수신)`,
          });
          lastEmit = now;
        }
      }
    );
    return result;
  } finally {
    clearInterval(heartbeat);
  }
};
