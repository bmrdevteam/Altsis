/**
 * runsInMode 한 곳이 실행 방식마다 도구를 고른다. MCP는 도구 정의의 mcp 칸(tools/mcpExposure.js)으로 고르고,
 * 채팅·예약·이벤트는 새 칸(mcp·studentData·needsScreen·external)과 상관없이 전과 같다.
 */
import { getTool, listTools } from "../../tools/registry.js";
import { runsInMode } from "../modeTools.js";

describe("runsInMode", () => {
  test("MCP는 mcp 칸이 read이고 금지 조건이 없는 도구만 고른다", () => {
    expect(runsInMode(getTool("get_my_todos"), "mcp")).toBe(true);
    expect(runsInMode(getTool("get_pending_approvals"), "mcp")).toBe(true);
    for (const name of ["get_my_students", "get_current_screen", "web_search", "remember", "generate_image"]) {
      expect([name, runsInMode(getTool(name), "mcp")]).toEqual([name, false]);
    }
    // 실행 고리용 도구(toRuntimeTool)는 mcp 칸을 싣지 않으므로 MCP에서 돌지 않는다.
    expect(runsInMode({ name: "x", readOnly: true, effect: "read" }, "mcp")).toBe(false);
  });

  test("채팅·예약·이벤트 고르기는 MCP 칸과 상관없다", () => {
    for (const tool of listTools()) {
      const plain = { ...tool, mcp: undefined, studentData: false, needsScreen: false, external: false, mcpRedact: [] };
      for (const mode of ["chat", "schedule", "event"]) {
        expect([tool.name, mode, runsInMode(tool, mode)]).toEqual([tool.name, mode, runsInMode(plain, mode)]);
      }
    }
  });
});
