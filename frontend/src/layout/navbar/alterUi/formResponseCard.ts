import type { TAlterFormResponseDraft, TAlterFormResponseSnapshot } from "contexts/alterContext";
import { isFormResponseWritableType } from "utils/formResponseDraft";
import { redactImagesForPreview } from "utils/formResponseSlots";
import {
  fieldTypeLabel,
  firstHeadingFromContent,
  formatDraftFieldText,
  looksLikeRichDraftText,
  previewFieldLabel,
} from "./draftPreview";

export type TFormResponseCardEntry = {
  fieldId: string;
  label: string;
  text: string;
  rich: boolean;
};

export type TFormResponseCard = {
  title: string;
  meta: string;
  summary: string;
  /** 비워 둔 칸이 있을 때 한 줄 */
  checkNote?: string;
  entries: TFormResponseCardEntry[];
  /** 「원본 보기」에 보일 칸별 글 */
  sourceText: string;
};

const isBlank = (value: unknown) =>
  value == null ||
  (typeof value === "string" && !value.trim()) ||
  (Array.isArray(value) && value.length === 0);

const plainHeading = (line: string) => line.replace(/<[^>]+>/g, "").trim();

/**
 * 칸 이름을 본문 첫 제목이나 첫 줄에서 땄으면 본문에서는 그 줄을 뺀다.
 * 빼지 않으면 같은 제목이 칸 이름과 본문에 두 번 보인다(시안 E: 제목은 한 번만).
 */
export const withoutLeadingTitle = (text: string, title: string) => {
  const t = String(text || "");
  if (!title) return t;
  const md = t.match(/^#{1,6}\s+(.+)$/m);
  if (md && plainHeading(md[1]) === title) return t.replace(md[0], "").replace(/^\s*\n/, "").trim();
  const html = t.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (html && plainHeading(html[1]) === title) return t.replace(html[0], "").trim();
  const [first, ...rest] = t.trim().split("\n");
  if (plainHeading(first) === title) return rest.join("\n").trim();
  return t;
};

/**
 * 양식 응답 초안 카드에 보일 것을 한 번에 정한다: 제목은 양식 이름 한 번, 요약은 쉬운 말로
 * ("4칸 중 3칸 채움"), 비워 둔 칸은 확인할 칸으로 따로 알린다. 안쪽 말(필드·반영 예정)은 쓰지 않는다.
 */
export const formResponseCard = (
  draft: TAlterFormResponseDraft,
  snap?: TAlterFormResponseSnapshot | null,
  applied = false
): TFormResponseCard => {
  const fieldById = new Map((snap?.fields || []).map((f) => [f.fieldId, f]));
  const byField = draft.byField || {};
  const entries: TFormResponseCardEntry[] = [];
  const blanks: string[] = [];
  let kept = 0;
  for (const [fieldId, value] of Object.entries(byField)) {
    const field = fieldById.get(fieldId);
    const raw = formatDraftFieldText(value, field);
    const shown = redactImagesForPreview(raw || "");
    let label = previewFieldLabel(fieldId, raw, field);
    let text = shown;
    const named = String(field?.label || "").trim();
    // 칸 이름을 본문에서 땄을 때만 본문에서 뺀다. 빼고 나서 아무것도 안 남으면 이름을 종류로 바꾼다.
    if (label !== named) {
      const rest = withoutLeadingTitle(shown, label);
      if (rest.trim()) text = rest;
      else label = fieldTypeLabel(field?.type) || "칸";
    }
    if (!text.trim()) {
      blanks.push(label);
      continue;
    }
    if (draft.fillEmptyOnly && !isBlank(snap?.responses?.[fieldId])) kept += 1;
    entries.push({ fieldId, label, text, rich: field?.type === "docResponse" || looksLikeRichDraftText(text) });
  }
  // 초안이 건드리지 않았는데 아직 비어 있는 칸도 확인할 칸이다.
  for (const field of snap?.fields || []) {
    if (field.fieldId in byField || !isFormResponseWritableType(field.type)) continue;
    if (isBlank(snap?.responses?.[field.fieldId])) blanks.push(String(field.label || "").trim() || fieldTypeLabel(field.type) || "칸");
  }
  const total = entries.length + blanks.length;
  const firstHeading = entries.length ? firstHeadingFromContent(String(byField[entries[0].fieldId] ?? "")) : "";
  const summary = [
    `${total}칸 중 ${entries.length}칸 채움`,
    kept ? `이미 쓴 ${kept}칸은 그대로` : "",
    applied ? "" : "아직 넣지 않음",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    title: String(snap?.formTitle || "").trim() || firstHeading || "양식 응답 초안",
    meta: "양식 응답 초안",
    summary,
    checkNote: blanks.length
      ? `확인할 칸 ${blanks.length}개: ${blanks.slice(0, 3).join(", ")}${blanks.length > 3 ? " 외" : ""}`
      : undefined,
    entries,
    sourceText: entries.map((e) => `${e.label}\n${e.text}`).join("\n\n"),
  };
};
