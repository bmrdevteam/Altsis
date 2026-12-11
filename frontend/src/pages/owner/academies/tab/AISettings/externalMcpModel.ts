import { TAlterMcpServer } from "types/alterMcpServers";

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
