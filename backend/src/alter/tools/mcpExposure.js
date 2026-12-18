/**
 * 도구를 MCP(학교 밖 AI 앱)로 내보내도 되는지 정하는 규칙 한 곳.
 * defineTool이 정의 단계에서 이 규칙으로 막고(throw), agent/modeTools.js의 runsInMode(tool, "mcp")와
 * mcp/server.js가 같은 규칙으로 목록을 고른다. 도구 이름 목록이 아니라 도구 정의의 칸으로 판단한다.
 *
 * - mcp: "read"는 MCP로 내보내고, "off"는 내보내지 않는다. 모든 도구가 반드시 적는다.
 *   쓰기 도구를 MCP에서 제안만 하는 "confirm"은 확인 카드 링크 경로가 생기면 더한다.
 * - studentData: 학생 정보(명단·평가·기록·제출·결재 신청자·학사 검색)를 돌려줄 수 있다.
 * - needsScreen: 열린 화면을 읽는다. MCP에는 화면이 없다.
 * - external: 학교 밖에서 온 글(외부 MCP·웹·구글)을 돌려준다.
 * - mcpRedact: MCP로 내보낼 때 결과에서 지울 칸 이름. 학생 정보 도구는 이것이 있어야 "read"가 된다.
 *
 * studentData는 예약 알림 가리기(registry.runTool → readStudentData)가, external은 외부 글 뒤 쓰기 막기
 * (tools/lib/externalGuard.js)가 함께 본다. 내보내는 목록은 tests/services/alterMcpServer.test.js에
 * 글자 그대로 적혀 있으니, "read"를 더하는 PR은 그 목록도 고친다.
 */

export const MCP_VALUES = Object.freeze(["read", "off"]);

/**
 * "read"로 내보낼 수 없는 까닭. 내보내도 되면 빈 문자열.
 * @param {{ readOnly?: boolean, effect?: string, chatOnly?: boolean, needsScreen?: boolean, external?: boolean, studentData?: boolean, mcpRedact?: string[] }} tool
 */
export const mcpBlockReason = (tool) => {
  if (tool?.readOnly !== true || tool?.effect === "write") return "쓰기 도구는 MCP로 읽기 내보내기를 할 수 없습니다";
  if (tool.chatOnly === true) return "채팅 전용 도구는 채팅 화면의 흐름을 전제로 합니다";
  if (tool.needsScreen === true) return "열린 화면을 읽는 도구는 MCP에 화면이 없습니다";
  if (tool.external === true) return "학교 밖 글을 돌려주는 도구는 다시 학교 밖으로 내보내지 않습니다";
  if (tool.studentData === true && !(Array.isArray(tool.mcpRedact) && tool.mcpRedact.length > 0)) {
    return "학생 정보 도구는 지울 칸(mcpRedact)을 적어야 합니다";
  }
  return "";
};

/** 이 도구를 MCP로 내보내는가. */
export const exposedToMcp = (tool) => tool?.mcp === "read" && mcpBlockReason(tool) === "";

/** 정의 단계 검사(defineTool). 어기면 로드 때 실패한다. */
export const checkMcpSpec = (name, spec, tool) => {
  if (!MCP_VALUES.includes(spec.mcp)) {
    throw new Error(`${name} 은 MCP로 내보낼지 mcp 칸에 적어야 합니다(${MCP_VALUES.map((v) => `"${v}"`).join(" 또는 ")}).`);
  }
  if (spec.mcpRedact !== undefined && !(Array.isArray(spec.mcpRedact) && spec.mcpRedact.every((key) => typeof key === "string" && key))) {
    throw new Error(`${name} mcpRedact 는 지울 칸 이름 목록이어야 합니다.`);
  }
  if (spec.mcp !== "read") return;
  // 내보내는 도구는 학생 정보를 돌려주는지 매번 적는다(빠뜨려 학생 정보가 나가지 않게).
  if (typeof spec.studentData !== "boolean") {
    throw new Error(`${name} 은 mcp "read" 라서 studentData 를 true/false 로 적어야 합니다.`);
  }
  const reason = mcpBlockReason(tool);
  if (reason) throw new Error(`${name} 은 mcp "read" 로 둘 수 없습니다: ${reason}.`);
};
