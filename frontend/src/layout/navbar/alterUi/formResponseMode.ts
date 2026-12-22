/**
 * 응답 초안 설정 카드에 보일 쓰는 방식(#2481). 옛 기안이 든 응답 화면에서는 저절로 다듬기가 골라지는데,
 * 카드가 접혀 있으면 어떤 방식인지 보이지 않았다. 다듬기라도 채운 글이 없으면 양식을 채우는 일이다.
 */
export type FormResponseModeField = { type?: string; template?: string; currentValue?: unknown };

const hasWrittenValue = (f: FormResponseModeField) => {
  const v = f.currentValue;
  const text = typeof v === "string" ? v.trim() : v == null ? "" : JSON.stringify(v);
  if (!text || text === "[]" || text === "{}") return false;
  return String(f.type) !== "docResponse" || text !== String(f.template || "").trim();
};

/** 응답 초안의 쓰는 방식 한 조각: 새로 쓰기 / 채운 글 다듬기 / 빈 양식 채우기. */
export const formResponseModePart = (mode: "create" | "refine", fields: FormResponseModeField[] = []) =>
  mode === "create" ? "새 작성" : fields.some(hasWrittenValue) ? "다듬기" : "양식에 채우기";
