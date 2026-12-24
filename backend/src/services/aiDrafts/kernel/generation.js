/**
 * 생성 호출 도우미: 토큰 합산, 제공자 오류 변환, 진행 표시가 있는 스트림 생성.
 * aiSkills.js에서 옮겨 온 초안 스킬 공용 커널(#874). 동작은 옮기기 전과 같다.
 */
import { AI_ERRORS } from "../../aiPromptPolicy.js";
import { generateTextStream } from "../../aiProvider.js";
import { saidOf, say, withAlterSafety } from "../../aiAlterPublic.js";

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

export const mapProviderError = (err) => {
  if (err?.code === "AI_TIMEOUT" || err?.status === 504) {
    return AI_ERRORS.GENERATION_FAILED;
  }
  if (err?.status === 404) return AI_ERRORS.MODEL_NOT_FOUND;
  if (err?.status === 401 || err?.status === 403) return AI_ERRORS.INVALID_API_KEY;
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
  // 진행 이름표가 틀로 만든 글이면(think.label.*) 줄도 틀로 만든다 — 글자는 같고 다른 언어 화면용 종류가 붙는다.
  const labelSay = saidOf(progressLabel)?.key ? saidOf(progressLabel) : null;
  const line = (key, params, text) => (labelSay ? say(key, { labelSay, ...params }).text : text);
  const heartbeat = setInterval(() => {
    const seconds = Math.round((Date.now() - lastEmit) / 1000);
    emit("step", { message: line("think.waiting", { seconds }, `${progressLabel} (대기 중… ${seconds}초)`) });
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
          emit("step", { message: line("think.received", { chars }, `${progressLabel} (${chars}자 수신)`) });
          lastEmit = now;
        }
      }
    );
    return result;
  } finally {
    clearInterval(heartbeat);
  }
};
