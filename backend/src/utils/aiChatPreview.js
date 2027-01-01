/**
 * 활동 챗봇의 마지막 메시지 미리보기(AIChatSession.lastMessagePreview, 응답에 담기는 요약).
 * 새 미리보기는 글머리 표시 없이 저장한다. 제목 표시(###)로 시작하는 것은 의견만 저장하기 전의 피드백이라
 * 읽을 때 수준과 점수를 적던 목록 줄을 뺀다.
 */
const PREVIEW_CHARS = 100;

/** 저장할 미리보기. */
export const previewOf = (text) =>
  String(text || "").replace(/^(?:#{1,6}|-)\s+/gm, "").substring(0, PREVIEW_CHARS);

/** 보여 줄 미리보기. */
export const shownPreview = (preview) => {
  const text = String(preview || "");
  if (!text.startsWith("### ")) return text;
  return previewOf(text.split("\n").filter((line) => !line.startsWith("-")).join("\n"));
};

/** 미리보기가 든 대화나 요약. 미리보기가 없으면(다른 답이면) 그대로. */
export const withShownPreview = (value) =>
  typeof value?.lastMessagePreview === "string" ? { ...value, lastMessagePreview: shownPreview(value.lastMessagePreview) } : value;
