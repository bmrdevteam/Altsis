import { TAlterMcpServer, TAlterMcpServerTool, TAlterMcpToolField } from "types/alterMcpServers";

/** 서버 카드 아래 한 줄: 주소, 상태, 허용 도구 수, 마지막 오류. */
export function serverDetail(server: TAlterMcpServer): string {
  const allowed = server.tools.filter((tool) => tool.allowed).length;
  return [
    server.url,
    server.enabled ? "켜짐" : "꺼짐",
    `도구 ${server.tools.length}개 중 ${allowed}개 허용`,
    server.hasToken ? "토큰 있음" : "",
    server.lastError ? `마지막 오류: ${server.lastError}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** 인자 옆 짧은 설명: 필수인지, 보낼 수 없는 인자인지. */
export function fieldNote(field: TAlterMcpToolField): string {
  if (field.sensitive) return "학생 정보일 수 있어 보낼 수 없음";
  return field.required ? "필수" : "";
}

/** 인자 하나를 켜거나 끈 뒤의 허용 인자 목록. 보낼 수 없는 인자는 넣지 않는다. */
export function nextAllowedFields(tool: TAlterMcpServerTool, key: string, on: boolean): string[] {
  return (tool.fields || [])
    .filter((field) => !field.sensitive && (field.key === key ? on : field.allowed))
    .map((field) => field.key);
}

/** 허용했지만 필수 인자를 아직 허용하지 않아 제대로 부를 수 없는 도구의 안내. */
export function missingRequired(tool: TAlterMcpServerTool): string {
  if (!tool.allowed) return "";
  const missing = (tool.fields || []).filter((field) => field.required && !field.allowed).map((field) => field.key);
  return missing.length ? `필수 인자(${missing.join(", ")})를 허용하지 않아 Alter가 이 도구를 제대로 부르지 못합니다.` : "";
}
