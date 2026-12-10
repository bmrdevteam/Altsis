/** 에이전트가 되묻는 선택지 카드(ask_user). 대화 안에 문장 + 작은 선택지로 보인다. */
export type TAlterAskCard = {
  id?: string;
  question: string;
  options: { label: string; description?: string }[];
  multiple?: boolean;
  allowText?: boolean;
};

/** 서버가 준 값을 카드 모양으로 확인한다. 모양이 틀리면 카드를 보이지 않는다. */
export const askCardOf = (value: unknown): TAlterAskCard | null => {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const question = String(raw.question || "").trim();
  const options = (Array.isArray(raw.options) ? raw.options : [])
    .map((item) => {
      const row = (item || {}) as Record<string, unknown>;
      const label = String(row.label || "").trim();
      const description = String(row.description || "").trim();
      return label ? { label, ...(description ? { description } : {}) } : null;
    })
    .filter((item): item is { label: string; description?: string } => !!item)
    .slice(0, 6);
  if (!question || options.length < 2) return null;
  return {
    ...(raw.id ? { id: String(raw.id) } : {}),
    question,
    options,
    multiple: raw.multiple === true,
    allowText: raw.allowText !== false,
  };
};

/** 고른 답을 사용자 메시지 한 줄로 만든다. 아무것도 없으면 빈 문자열. */
export const askAnswerText = (selected: string[], text: string): string => {
  const picked = selected.map((s) => s.trim()).filter(Boolean);
  const extra = text.trim();
  if (!picked.length) return extra;
  return extra ? `${picked.join(", ")} — ${extra}` : picked.join(", ");
};
