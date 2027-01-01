/**
 * 채팅 글의 한 줄 미리보기(방 목록·알림·공지 띠). 1:1 메신저와 보드 채팅이 함께 쓴다.
 * 답장은 글 앞에 인용 줄(「> 이름[시각] : 원문」)이 붙어 저장된다(화면 chatMessageExtras.ts formatQuotePrefix).
 * 앞에서부터 자르면 답장 대신 원문이 보이므로 인용을 떼고 자른다.
 */
const LIST_LENGTH = 100;
const QUOTE_HEAD = "> ";

/** 인용을 뺀 답장 글. 인용뿐인 글은 그대로 둔다. */
export const withoutQuote = (content) => {
  const text = String(content || "");
  const lines = text.split("\n");
  const from = lines.findIndex((line) => !line.startsWith(QUOTE_HEAD));
  return from > 0 ? lines.slice(from).join("\n").trim() || text : text;
};

/** 방 목록의 마지막 글과 알림에 쓰는 글 */
export const lastMessagePreview = ({ content, messageType, attachment } = {}) => {
  if (messageType === "image") return "[이미지]";
  if (messageType === "file") return `[파일] ${attachment?.fileName || ""}`;
  return withoutQuote(content).substring(0, LIST_LENGTH);
};
