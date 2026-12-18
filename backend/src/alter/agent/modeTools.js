/**
 * 실행 방식(채팅·예약·이벤트·MCP)마다 모델에게 줄 도구를 고르는 규칙 한 곳.
 * 예약·이벤트는 사람이 보지 않는 실행이라 쓰기 도구와 채팅 전용 도구를 싣지 않는다.
 * MCP(학교 밖 AI 앱)는 도구 정의의 mcp 칸이 "read"이고 tools/mcpExposure.js의 금지 조건에 안 걸리는 도구만 싣는다.
 * 루프(runAlterAgent), MCP 서버(mcp/server.js), 프롬프트 의미 테스트가 같은 함수를 쓴다.
 */
import { exposedToMcp } from "../tools/mcpExposure.js";

export const UNATTENDED = new Set(["schedule", "event"]);

export const isWriteTool = (tool) => tool?.readOnly === false || tool?.effect === "write";

export const runsInMode = (tool, mode) => {
  if (mode === "mcp") return exposedToMcp(tool);
  if (tool?.chatOnly === true && mode !== "chat") return false;
  if (UNATTENDED.has(mode) && isWriteTool(tool)) return false;
  return true;
};
