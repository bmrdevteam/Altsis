import { sentence } from "../messages/sentences.js";
/**
 * docResponse(응답 문서): 필수면 비어 있으면 거부, 필수+템플릿과 동일하면 거부
 * @returns {{ message: string, code: string, params: object }|null} 오류(응답 본문) 또는 null
 */
export function validateDocResponseField(field, value) {
  const template = (field.content ?? "").trim();
  const answer = typeof value === "string" ? value.trim() : "";
  if (field.required && !answer) {
    return sentence("requiredFieldMissing", { label: field.label });
  }
  if (field.required && template && answer === template) {
    return sentence("docTemplateUnchanged", { label: field.label });
  }
  return null;
}
