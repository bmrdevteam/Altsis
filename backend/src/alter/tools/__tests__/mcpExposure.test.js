/**
 * MCP 내보내기 규칙(tools/mcpExposure.js): 모든 도구는 mcp 칸을 적고, "read"는 금지 조건에 걸리면
 * 정의 단계(defineTool)에서 실패한다. 예약 실행·MCP·외부 도구 막기가 같은 칸을 본다.
 */
import { z } from "zod";
import { defineTool } from "../defineTool.js";
import { exposedToMcp, mcpBlockReason } from "../mcpExposure.js";
import { listTools } from "../registry.js";

const readSpec = (extra = {}) => ({
  name: "test_mcp_read",
  label: "테스트 읽기",
  description: "테스트",
  input: z.object({}).strict(),
  permission: { roles: ["teacher"], access: "self" },
  readOnly: true,
  promptHints: ["테스트"],
  handler: async () => ({ summary: "x" }),
  mcp: "read",
  studentData: false,
  ...extra,
});

describe("MCP 내보내기 칸", () => {
  test("mcp 칸을 빠뜨리거나 모르는 값을 적으면 정의 단계에서 실패한다", () => {
    const { mcp, ...missing } = readSpec();
    expect(mcp).toBe("read");
    expect(() => defineTool(missing)).toThrow(/mcp 칸/);
    expect(() => defineTool(readSpec({ mcp: "write" }))).toThrow(/mcp 칸/);
    expect(() => defineTool(readSpec({ mcp: "off", mcpRedact: "respondent" }))).toThrow(/mcpRedact/);
  });

  test('"read"는 학생 정보 여부를 적어야 하고, 금지 조건에 걸리면 실패한다', () => {
    const { studentData, ...unstated } = readSpec();
    expect(studentData).toBe(false);
    expect(() => defineTool(unstated)).toThrow(/studentData/);
    expect(() => defineTool(readSpec({ chatOnly: true }))).toThrow(/채팅 전용/);
    expect(() => defineTool(readSpec({ needsScreen: true }))).toThrow(/화면/);
    expect(() => defineTool(readSpec({ external: true }))).toThrow(/학교 밖/);
    expect(() => defineTool(readSpec({ studentData: true }))).toThrow(/mcpRedact/);
    const redacted = defineTool(readSpec({ name: "test_mcp_redacted", studentData: true, mcpRedact: ["respondent"] }));
    expect(exposedToMcp(redacted)).toBe(true);
  });

  test('"off"는 금지 조건이 있어도 정의할 수 있고 내보내지 않는다', () => {
    const tool = defineTool(readSpec({ name: "test_mcp_off", mcp: "off", needsScreen: true, studentData: true }));
    expect(tool).toMatchObject({ mcp: "off", needsScreen: true, studentData: true, external: false, mcpRedact: [] });
    expect(exposedToMcp(tool)).toBe(false);
  });

  test("쓰기 도구는 MCP로 읽기 내보내기를 할 수 없다", () => {
    expect(mcpBlockReason({ readOnly: false, effect: "write", mcp: "read" })).toMatch(/쓰기/);
    expect(exposedToMcp({ readOnly: false, effect: "write", mcp: "read" })).toBe(false);
  });

  test("레지스트리의 모든 도구가 mcp 칸을 적었고, 학생 정보·화면 도구 표시는 도구 정의에 있다", () => {
    for (const tool of listTools()) expect([tool.name, ["read", "off"].includes(tool.mcp)]).toEqual([tool.name, true]);
    const flagged = (field) => listTools().filter((tool) => tool[field]).map((tool) => tool.name).sort();
    expect(flagged("needsScreen")).toEqual(["count_screen_rows", "get_current_screen"]);
    expect(flagged("studentData")).toEqual([
      "count_screen_rows",
      "get_course_evaluations",
      "get_current_screen",
      "get_form_submission_status",
      "get_google_drive_file",
      "get_my_day",
      "get_my_students",
      "get_pending_approvals",
      "get_student_records",
      "grade_responses",
      "read_board_posts",
      "read_form_responses",
      "search_school_data",
      "search_school_users",
    ]);
  });
});
