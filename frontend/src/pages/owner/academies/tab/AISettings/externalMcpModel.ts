import i18n from "i18n";
import { TAlterMcpServer, TAlterMcpServerTool, TAlterMcpToolField } from "types/alterMcpServers";

/** 서버 카드 아래 한 줄: 주소, 상태, 허용 도구 수, 마지막 오류. */
export function serverDetail(server: TAlterMcpServer): string {
  const allowed = server.tools.filter((tool) => tool.allowed).length;
  return [
    server.url,
    server.enabled ? i18n.t("owner:mcp.on") : i18n.t("owner:mcp.off"),
    i18n.t("owner:mcp.toolsAllowed", { total: server.tools.length, allowed }),
    server.hasToken ? i18n.t("owner:mcp.hasToken") : "",
    server.lastError ? i18n.t("owner:mcp.lastError", { error: server.lastError }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

/** 인자 옆 짧은 설명: 필수인지, 보낼 수 없는 인자인지. */
export function fieldNote(field: TAlterMcpToolField): string {
  if (field.sensitive) return i18n.t("owner:mcp.sensitive");
  return field.required ? i18n.t("owner:mcp.required") : "";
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
  return missing.length ? i18n.t("owner:mcp.missingRequired", { fields: missing.join(", ") }) : "";
}
