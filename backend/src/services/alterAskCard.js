/**
 * 되묻기 카드(ask_user)를 저장 가능한 모양으로 줄인다. 모양이 틀리면 저장하지 않는다.
 * 대화 저장(alterConversations.appendAlterTurn)이 답 메시지의 ask로 쓴다.
 */
export const normalizeAskCard = (ask) => {
  if (!ask || typeof ask !== "object") return null;
  const text = (value, max) => String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  const question = text(ask.question, 200);
  const options = (Array.isArray(ask.options) ? ask.options : [])
    .map((item) => ({
      label: text(item?.label, 60),
      description: text(item?.description, 120) || undefined,
      ref: text(item?.ref, 40) || undefined,
    }))
    .filter((item) => item.label)
    .slice(0, 6);
  if (!question || options.length < 2) return null;
  const facts = text(ask.facts, 200);
  return {
    id: text(ask.id, 32),
    question,
    ...(facts ? { facts } : {}),
    options,
    multiple: ask.multiple === true,
    allowText: ask.allowText !== false,
    ...(ask.decideForMe === true ? { decideForMe: true } : {}),
  };
};
