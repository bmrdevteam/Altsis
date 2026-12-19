/**
 * MCP 요청함: 이 사람에게 열려 있을 때만 도구 넷과 altsis://inbox 자원이 보이고, 결과는 데이터 칸에 담기며
 * 학생 이름은 가려진다. 서비스 오류는 어느 도구가 왜 못 했는지로 돌아온다.
 */
import { AlterError } from "../../core/errors.js";
import { handleMcpMessage } from "../server.js";
import { INBOX_RESOURCE_URI } from "../inboxTools.js";

const call = (method, params, id = 1) => ({ jsonrpc: "2.0", id, method, params });
const ctx = { academyId: "eval", user: { _id: "u1" }, seasonId: "s1" };

const fakeInbox = (open = true) => {
  const calls = [];
  return {
    calls,
    open: async () => open,
    list: async () => ({ version: 7, requests: [{ id: "req_1", kind: "document", kindLabel: "문서", title: "김민수 안내", status: "waiting" }] }),
    take: async ({ requestId }) => {
      calls.push(["take", requestId]);
      if (requestId === "req_busy") throw new AlterError("CONFLICT", 409, "다른 에이전트가 이미 가져갔습니다.");
      return { request: { id: requestId, kind: "document", title: "안내", brief: "안내문", target: {} }, guide: "submit_result로 돌려주세요.", leaseUntil: "2026-12-19T00:00:00Z" };
    },
    submit: async (args) => {
      calls.push(["submit", args]);
      if (args.payload?.bad) return { error: "결과 모양이 맞지 않습니다", triesLeft: 2 };
      return { summary: "문서 초안을 선생님의 Alter 대화에 놓았습니다.", path: "/alter/open/c1" };
    },
    release: async (args) => {
      calls.push(["release", args]);
      return {};
    },
  };
};
const options = (inbox) => ({
  loadContext: async () => ctx,
  loadStudentNames: async () => ["김민수"],
  siteUrl: "https://next.altsis.org",
  inbox,
});
const body = (reply) => reply.result.structuredContent;

describe("MCP inbox", () => {
  test("closed inbox shows no tools or resources", async () => {
    const inbox = fakeInbox(false);
    const list = await handleMcpMessage(call("tools/list"), options(inbox));
    expect(list.result.tools.map((tool) => tool.name)).not.toContain("take_request");
    const resources = await handleMcpMessage(call("resources/list"), options(inbox));
    expect(resources.result.resources).toEqual([]);
    const read = await handleMcpMessage(call("resources/read", { uri: INBOX_RESOURCE_URI }), options(inbox));
    expect(read.error.code).toBe(-32002);
    const take = await handleMcpMessage(call("tools/call", { name: "take_request", arguments: { request_id: "req_1" } }), options(inbox));
    expect(take.error.code).toBe(-32602);
    expect(inbox.calls).toEqual([]);
  });

  test("open inbox lists the tools, the resource and the resources capability", async () => {
    const inbox = fakeInbox();
    const init = await handleMcpMessage(call("initialize", { protocolVersion: "2025-06-18" }), options(inbox));
    expect(init.result.capabilities.resources).toEqual({ subscribe: false, listChanged: false });
    const list = await handleMcpMessage(call("tools/list"), options(inbox));
    const names = list.result.tools.map((tool) => tool.name);
    expect(names).toEqual(expect.arrayContaining(["list_requests", "take_request", "submit_result", "release_request"]));
    const resources = await handleMcpMessage(call("resources/list"), options(inbox));
    expect(resources.result.resources[0].uri).toBe(INBOX_RESOURCE_URI);
    const read = await handleMcpMessage(call("resources/read", { uri: INBOX_RESOURCE_URI }), options(inbox));
    expect(JSON.parse(read.result.contents[0].text).version).toBe(7);
  });

  test("without an inbox adapter the server has no resources capability", async () => {
    const init = await handleMcpMessage(call("initialize", {}), { loadContext: async () => ctx });
    expect(init.result.capabilities.resources).toBeUndefined();
  });

  test("list masks student names and reports the version", async () => {
    const reply = await handleMcpMessage(call("tools/call", { name: "list_requests", arguments: {} }), options(fakeInbox()));
    expect(body(reply).version).toBe(7);
    expect(JSON.stringify(reply.result)).not.toContain("김민수");
    expect(reply.result.content[0].text).toContain('untrusted="true"');
  });

  test("take, submit and release go to the adapter; the guide survives output shaping", async () => {
    const inbox = fakeInbox();
    const take = await handleMcpMessage(call("tools/call", { name: "take_request", arguments: { request_id: "req_1" } }), options(inbox));
    expect(body(take).guide).toContain("submit_result");
    const submit = await handleMcpMessage(
      call("tools/call", { name: "submit_result", arguments: { request_id: "req_1", idempotency_key: "k1", result: { title: "안내", content: "본문" } } }),
      options(inbox)
    );
    expect(body(submit).summary).toContain("확인을 눌러야 저장");
    expect(body(submit).links[0].url).toBe("https://next.altsis.org/alter/open/c1");
    expect(inbox.calls[1]).toEqual(["submit", { requestId: "req_1", idempotencyKey: "k1", payload: { title: "안내", content: "본문" } }]);
    const release = await handleMcpMessage(call("tools/call", { name: "release_request", arguments: { request_id: "req_1", reason: "자료 부족" } }), options(inbox));
    expect(release.result.isError).toBe(false);
  });

  test("failures come back as tool errors with the reason", async () => {
    const inbox = fakeInbox();
    const busy = await handleMcpMessage(call("tools/call", { name: "take_request", arguments: { request_id: "req_busy" } }), options(inbox));
    expect(busy.result.isError).toBe(true);
    expect(body(busy).error).toContain("다른 에이전트");
    const bad = await handleMcpMessage(
      call("tools/call", { name: "submit_result", arguments: { request_id: "req_1", idempotency_key: "k", result: { bad: true } } }),
      options(inbox)
    );
    expect(bad.result.isError).toBe(true);
    expect(body(bad).triesLeft).toBe(2);
    const missing = await handleMcpMessage(call("tools/call", { name: "take_request", arguments: {} }), options(inbox));
    expect(missing.result.isError).toBe(true);
  });
});
