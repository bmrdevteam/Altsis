/**
 * MCP 서버: 도구 정의의 mcp 칸으로 고른 읽기 도구만 보이고, 쓰기·학생 정보 도구는 부를 수 없으며,
 * 결과에서 도구가 적은 칸(응답자 이름)을 지운다. HTTP 핸들러는 토큰·출처·횟수·접근을 본다.
 */
import { handleMcpMessage, listMcpTools, redactForMcp } from "../../src/alter/mcp/server.js";
import { mcpBlockReason } from "../../src/alter/tools/mcpExposure.js";
import { listTools } from "../../src/alter/tools/registry.js";

/**
 * MCP(학교 밖 AI 앱)로 내보내는 도구 목록을 글자 그대로 적어 둔다. 도구 정의의 mcp 칸을 바꿔 목록이 달라지면
 * 이 시험이 실패한다. 일부러 바꾼 PR만 이 목록을 함께 고쳐, 학교 밖으로 나가는 자료가 PR 차이에 보이게 한다.
 */
const EXPOSED = [
  "get_calendar",
  "get_my_courses",
  "get_my_todos",
  "get_pending_approvals",
  "lookup_credit_rules",
  "search_product_guide",
];
import {
  createMcpHandler,
  MCP_IP_REQUESTS_PER_MINUTE,
  MCP_REQUESTS_PER_MINUTE,
  mcpParseError,
  resetMcpSlots,
} from "../../src/routes/alterMcpHandler.js";

const call = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, params });
const teacherCtx = {
  academyId: "eval",
  user: { _id: "u1", auth: "member" },
  academy: { aiEnabled: true },
  school: { _id: "s1" },
  season: { _id: "season1" },
  seasonId: "season1",
  registration: { role: "teacher" },
};
const noContext = async () => {
  throw new Error("context should not load");
};

describe("MCP protocol", () => {
  test("lists only the read tools chosen for external clients", () => {
    const tools = listMcpTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(EXPOSED);
    for (const tool of tools) {
      expect(tool.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(tool.inputSchema.type).toBe("object");
    }
    expect(tools.map((tool) => tool.name)).not.toEqual(
      expect.arrayContaining(["get_student_records"])
    );
  });

  test("initialize, ping, list and notifications", async () => {
    const init = await handleMcpMessage(call("initialize", { protocolVersion: "2025-03-26" }), { loadContext: noContext });
    expect(init.result).toMatchObject({ protocolVersion: "2025-03-26", capabilities: { tools: {} } });
    const future = await handleMcpMessage(call("initialize", { protocolVersion: "2099-01-01" }), { loadContext: noContext });
    expect(future.result.protocolVersion).toBe("2025-06-18");
    expect((await handleMcpMessage(call("ping"), { loadContext: noContext })).result).toEqual({});
    expect(await handleMcpMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, { loadContext: noContext })).toBeNull();
    expect((await handleMcpMessage(call("resources/list"), { loadContext: noContext })).error.code).toBe(-32601);
    expect((await handleMcpMessage([call("ping")], { loadContext: noContext })).error.code).toBe(-32600);
    expect((await handleMcpMessage({ id: 1, method: "ping" }, { loadContext: noContext })).error.code).toBe(-32600);
  });

  test("write tools and student data tools cannot be called", async () => {
    for (const name of ["create_calendar_event", "remember", "get_student_records", "get_my_students", "get_course_evaluations", "get_form_submission_status", "web_search"]) {
      const reply = await handleMcpMessage(call("tools/call", { name, arguments: {} }), { loadContext: noContext });
      expect(reply.error.code).toBe(-32602);
    }
  });

  test("a call runs through the same role gate as chat", async () => {
    const student = await handleMcpMessage(call("tools/call", { name: "get_my_todos", arguments: {} }), {
      loadContext: async () => ({ ...teacherCtx, registration: { role: "student" } }),
    });
    expect(student.result.isError).toBe(true);
    expect(student.result.content[0].text).toContain("학생");
    const guide = await handleMcpMessage(call("tools/call", { name: "search_product_guide", arguments: { query: "출석" } }), {
      loadContext: async () => teacherCtx,
    });
    expect(guide.result.content[0].type).toBe("text");
    expect(JSON.parse(guide.result.content[0].text)).toEqual(guide.result.structuredContent);
  });

  test("every exported tool passes the exposure rule, and every other tool is marked off or blocked", () => {
    for (const tool of listTools()) {
      const exported = EXPOSED.includes(tool.name);
      expect([tool.name, tool.mcp === "read" && mcpBlockReason(tool) === ""]).toEqual([tool.name, exported]);
      // 학생 정보를 돌려주는 도구는 지울 칸을 적어야만 나간다.
      if (exported && tool.studentData) expect([tool.name, tool.mcpRedact.length > 0]).toEqual([tool.name, true]);
    }
  });

  test("the fields a tool lists are removed from results, wherever they are", () => {
    expect(
      redactForMcp({ items: [{ form: "결석계", respondent: "가학생", nested: { respondent: "나" } }], summary: "1건" }, ["respondent"])
    ).toEqual({ items: [{ form: "결석계", nested: {} }], summary: "1건" });
    expect(redactForMcp({ respondent: "가" }, [])).toEqual({ respondent: "가" });
  });

  test("a pending approval comes back without the respondent's name", async () => {
    const approval = { kind: "approve", boardTitle: "학생 결재", formTitle: "결석계", respondentName: "가학생" };
    const reply = await handleMcpMessage(call("tools/call", { name: "get_pending_approvals", arguments: {} }), {
      loadContext: async () => ({
        ...teacherCtx,
        loadSchoolTodos: async () => ({ items: [approval] }),
        loadCourseTodos: async () => ({ items: [] }),
      }),
    });
    expect(reply.result.isError).toBe(false);
    expect(reply.result.structuredContent.items).toHaveLength(1);
    expect(reply.result.structuredContent.items[0]).toMatchObject({ form: "결석계" });
    expect(reply.result.content[0].text).not.toContain("가학생");
  });
});

const response = () => {
  const res = { statusCode: 0, headers: {}, body: undefined };
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.set = (key, value) => {
    res.headers[key] = value;
    return res;
  };
  res.send = (body) => {
    res.body = body;
    return res;
  };
  res.json = res.send;
  res.end = () => res;
  return res;
};
const request = (body, headers = { authorization: "Bearer good" }) => ({ body, headers });

describe("MCP HTTP handler", () => {
  const audits = [];
  const handler = createMcpHandler({
    authenticate: async (raw) =>
      raw === "good" ? { academyId: "eval", user: { _id: "u1", auth: "member" }, seasonId: "season1", tokenId: "t1" } : null,
    resolveAccess: async () => ({ ...teacherCtx, academy: { aiEnabled: true, aiApiKey: "sk-secret" } }),
    audit: async (row) => audits.push(row),
  });
  beforeEach(() => {
    resetMcpSlots();
    audits.length = 0;
    process.env.URL = "http://localhost:3030";
  });

  test("needs a valid bearer token and a known origin", async () => {
    const noToken = response();
    await handler(request(call("ping"), {}), noToken);
    expect(noToken.statusCode).toBe(401);
    expect(noToken.headers["WWW-Authenticate"]).toContain("Bearer");
    const badOrigin = response();
    await handler(request(call("ping"), { authorization: "Bearer good", origin: "https://evil.example" }), badOrigin);
    expect(badOrigin.statusCode).toBe(403);
    const ok = response();
    await handler(request(call("ping"), { authorization: "Bearer good", origin: "http://localhost:3030" }), ok);
    expect(ok.body.result).toEqual({});
  });

  test("access is checked on every request and errors come back as JSON-RPC", async () => {
    const denied = createMcpHandler({
      authenticate: async () => ({ academyId: "eval", user: { _id: "u1" }, seasonId: "season1", tokenId: "t2" }),
      resolveAccess: async () => {
        const err = new Error("off");
        err.code = "AI_NOT_ENABLED";
        err.status = 403;
        err.isAlterError = true;
        throw Object.assign(err, { publicMessage: "off" });
      },
    });
    const res = response();
    await denied(request(call("tools/list")), res);
    expect(res.statusCode).toBe(403);
    expect(res.body.error).toBeTruthy();
    expect(res.body.id).toBe(1);
  });

  test("tool calls are audited and the reply carries no AI key", async () => {
    const res = response();
    await handler(request(call("tools/call", { name: "search_product_guide", arguments: { query: "보드" } })), res);
    expect(res.statusCode).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain("sk-secret");
    expect(audits[0]).toMatchObject({ skillId: "mcp:search_product_guide", kind: "read", reasonCode: "MCP" });
    // 계정 종류(member)가 아니라 채팅 기록과 같은 역할 이름으로 남는다.
    expect(audits[0].role).toBe("teacher");
    const note = response();
    await handler(request({ jsonrpc: "2.0", method: "notifications/initialized" }), note);
    expect(note.statusCode).toBe(202);
    const silentCall = response();
    await handler(request({ jsonrpc: "2.0", method: "tools/call", params: { name: "search_product_guide" } }), silentCall);
    expect(silentCall.statusCode).toBe(202);
    expect(audits).toHaveLength(1);
  });

  test("a body that is not JSON gets a JSON-RPC parse error, other errors pass through", () => {
    const res = response();
    const next = jest.fn();
    mcpParseError({ type: "entity.parse.failed", stack: "SyntaxError at ..." }, {}, res, next);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "요청 본문이 올바른 JSON이 아닙니다." },
    });
    expect(next).not.toHaveBeenCalled();
    const other = new Error("boom");
    mcpParseError(other, {}, response(), next);
    expect(next).toHaveBeenCalledWith(other);
  });

  test("limits requests per token per minute", async () => {
    let last;
    for (let i = 0; i <= MCP_REQUESTS_PER_MINUTE; i += 1) {
      last = response();
      await handler(request(call("ping", {}, i)), last);
    }
    expect(last.statusCode).toBe(429);
  });

  test("limits requests per address before the token is checked", async () => {
    let last;
    for (let i = 0; i <= MCP_IP_REQUESTS_PER_MINUTE; i += 1) {
      last = response();
      await handler({ ...request(call("ping", {}, i), { authorization: "Bearer wrong" }), ip: "203.0.113.9" }, last);
    }
    expect(last.statusCode).toBe(429);
    const other = response();
    await handler({ ...request(call("ping")), ip: "203.0.113.10" }, other);
    expect(other.body.result).toEqual({});
  });
});
