/** OpenAI 답(message)에서 글과 도구 호출을 꺼낸다. 요청 만들기와 보내기는 aiProvider.js·openaiResponses.js. */

/**
 * message.content / delta.content 가 문자열 또는 part 배열일 수 있다.
 * @param {unknown} content
 * @returns {string}
 */
export const openaiContentText = (content) => {
  if (content == null) return "";
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part?.text != null) return String(part.text);
      return "";
    })
    .join("");
};

/** JSON object arguments from a provider tool call. Invalid JSON becomes {}. */
export const parseToolArguments = (raw) => {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  if (typeof raw !== "string") return {};
  try {
    const value = JSON.parse(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) return value;
  } catch (_) {}
  return {};
};

export const openaiToolCallsFromMessage = (message) =>
  (Array.isArray(message?.tool_calls) ? message.tool_calls : [])
    .map((call) => ({
      id: String(call?.id || ""),
      name: String(call?.function?.name || "").trim(),
      arguments: parseToolArguments(call?.function?.arguments),
    }))
    .filter((call) => call.name);
