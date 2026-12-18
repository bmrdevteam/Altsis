/**
 * docResponse(응답 문서): 필수면 비어 있으면 거부, 필수+템플릿과 동일하면 거부
 * @returns {string|null} 오류 메시지 또는 null
 */
export function validateDocResponseField(field, value) {
  const template = (field.content ?? "").trim();
  const answer = typeof value === "string" ? value.trim() : "";
  if (field.required && !answer) {
    return `필수 항목을 입력해주세요: ${field.label}`;
  }
  if (field.required && template && answer === template) {
    return `템플릿을 수정한 뒤 제출해 주세요: ${field.label}`;
  }
  return null;
}
