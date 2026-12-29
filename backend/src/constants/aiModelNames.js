/** 화면에 보일 모델 이름. 표에 없는 모델은 제공자가 쓰는 이름(id)을 그대로 보인다. */
const AI_MODEL_NAMES = Object.freeze({
  "claude-haiku-5-5": "Claude Haiku 5.5",
  "claude-sonnet-5-5": "Claude Sonnet 5.5",
  "claude-sonnet-5-6": "Claude Sonnet 5.6",
  "gpt-6-luna": "GPT-6 Luna",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
});

/** @param {string} [model] */
export const aiModelName = (model) => (Object.hasOwn(AI_MODEL_NAMES, String(model)) ? AI_MODEL_NAMES[model] : String(model || ""));
