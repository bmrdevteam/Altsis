/**
 * 되묻는 카드의 단추와 함께 온 말. No domain imports.
 *
 * 입력란에 말을 써 둔 채 카드의 단추를 누르면 화면이 「고른 보기 — 쓴 말」 한 줄로 보낸다(frontend askCard.ts askAnswerText와 같은 꼴).
 * 전에는 단추 글만 가고 쓴 말은 입력란에 남아, 보낸 것인지 헷갈렸다(2026-12-30 사용자).
 */
const JOIN = " — ";

/** 그 단추를 누른 말이면 함께 쓴 말(없으면 ""). 아니면 null. */
export const pickedWith = (message, label) => {
  const text = String(message || "").trim();
  if (text === label) return "";
  return text.startsWith(label + JOIN) ? text.slice(label.length + JOIN.length).trim() : null;
};

/** 단추와 함께 쓴 말을 처음 요청 뒤에 잇는다. */
export const withMore = (request, more) => [String(request || "").trim(), more].filter(Boolean).join("\n");
