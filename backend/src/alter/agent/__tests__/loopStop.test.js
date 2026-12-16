import { runAgentLoop } from "../../../services/alterAgentProtocol.js";
import { createLoopGuard, STOP_RULES, stopNote } from "../../core/loopStop.js";
import { mustSayLines, stated } from "../../core/counts.js";

const tool = (name, execute, extra = {}) => ({
  name,
  label: name,
  readOnly: true,
  parameters: { type: "object" },
  description: "",
  execute,
  ...extra,
});

/** calls: 턴마다 부를 호출 목록. 끝나면 글로 답한다. systems에는 모델이 받은 시스템 지시가 쌓인다. */
const loop = (tools, calls, maxToolSteps = 10) => {
  let turn = 0;
  const systems = [];
  const generate = async ({ systemInstruction, forceFinal }) => {
    systems.push({ systemInstruction, forceFinal });
    if (forceFinal) return { text: "여기까지 확인했습니다.", toolCalls: [] };
    const next = calls[turn];
    turn += 1;
    if (!next) return { text: "끝", toolCalls: [] };
    return { text: "", toolCalls: next.map((call, i) => ({ id: `c${turn}_${i}`, ...call })) };
  };
  return runAgentLoop({ tools, serverCtx: {}, userMessage: "확인해 줘", generate, maxToolSteps }).then((result) => ({
    result,
    systems,
  }));
};

describe("고리 멈춤 규칙(core/loopStop)", () => {
  test("같은 호출을 세 번째 부르면 실행하지 않고 멈춘다", () => {
    const guard = createLoopGuard();
    expect(guard.beforeCall("a", { x: 1 })).toBeNull();
    expect(guard.beforeCall("a", { x: 2 })).toBeNull();
    expect(guard.beforeCall("a", { x: 1 })).toBeNull();
    expect(guard.beforeCall("a", { x: 1 })).toEqual({ rule: STOP_RULES.SAME_CALL, tool: "a", count: 3 });
  });

  test("모두 실패한 턴이 세 번 이어지면 멈추고, 성공한 턴이 끼면 다시 센다", () => {
    const guard = createLoopGuard();
    expect(guard.afterTurn([{ name: "a", failed: true }])).toBeNull();
    expect(guard.afterTurn([{ name: "a", failed: true }, { name: "b", failed: false }])).toBeNull();
    expect(guard.afterTurn([{ name: "a", failed: true }])).toBeNull();
    expect(guard.afterTurn([{ name: "a", failed: true }])).toBeNull();
    expect(guard.afterTurn([{ name: "c", failed: true }])).toEqual({ rule: STOP_RULES.ALL_FAILED, tool: "c", count: 3 });
  });

  test("한도는 앞서 멈춘 까닭을 덮지 않는다", () => {
    const guard = createLoopGuard();
    guard.beforeCall("a", {});
    guard.beforeCall("a", {});
    guard.beforeCall("a", {});
    expect(guard.capped(5).rule).toBe(STOP_RULES.SAME_CALL);
    expect(createLoopGuard().capped(5)).toEqual({ rule: STOP_RULES.STEP_LIMIT, tool: "", count: 5 });
    expect(stopNote({ rule: STOP_RULES.STEP_LIMIT })).toBe("");
  });
});

describe("runAgentLoop의 멈춤", () => {
  test("실패하는 쓰기 호출을 같은 인자로 되풀이하면 세 번째 전에 멈추고 까닭을 남긴다", async () => {
    let runs = 0;
    const write = tool(
      "save_thing",
      async () => {
        runs += 1;
        return { error: "저장할 수 없습니다." };
      },
      { readOnly: false }
    );
    const call = { name: "save_thing", arguments: { title: "a" } };
    const { result, systems } = await loop([write], [[call], [call], [call], [call], [call]]);
    expect(runs).toBe(2);
    expect(result.stop).toEqual({ rule: "same_call", tool: "save_thing", count: 3 });
    expect(result.capped).toBe(false);
    expect(result.toolSteps).toBe(3);
    expect(systems[systems.length - 1].systemInstruction).toContain("같은 도구를 같은 인자로 되풀이해 고리를 멈췄습니다");
    expect(result.text).toBe("여기까지 확인했습니다.");
  });

  test("인자를 바꿔도 모두 실패하는 턴이 이어지면 멈춘다", async () => {
    const failing = tool("find_x", async () => ({ error: "못 찾았습니다." }));
    const calls = [1, 2, 3, 4, 5, 6].map((n) => [{ name: "find_x", arguments: { q: `x${n}` } }]);
    const { result } = await loop([failing], calls);
    expect(result.stop).toEqual({ rule: "all_failed", tool: "find_x", count: 3 });
    expect(result.toolSteps).toBe(3);
  });

  test("성공하며 끝난 턴에는 stop이 없고, 한도에 닿으면 step_limit", async () => {
    const ok = tool("read_x", async (_ctx, args) => ({ summary: `읽음 ${args.q}` }));
    const { result: plain } = await loop([ok], [[{ name: "read_x", arguments: { q: 1 } }]]);
    expect(plain.stop).toBeUndefined();
    const many = [1, 2, 3].map((n) => [{ name: "read_x", arguments: { q: n } }]);
    const { result: capped } = await loop([ok], many, 2);
    expect(capped.capped).toBe(true);
    expect(capped.stop).toEqual({ rule: "step_limit", tool: "", count: 2 });
  });
});

describe("Gemini 함수 호출 서명(이음오피스 6)", () => {
  test("모델이 준 호출 서명을 다음 요청의 도구 호출 기록에 그대로 남긴다", async () => {
    const seen = [];
    let turn = 0;
    const generate = async ({ messages }) => {
      seen.push(messages.map((m) => ({ ...m })));
      turn += 1;
      if (turn === 1) return { text: "", toolCalls: [{ id: "g0", name: "look", arguments: {}, signature: "sig-0" }] };
      return { text: "끝", toolCalls: [] };
    };
    await runAgentLoop({ tools: [tool("look", async () => ({ summary: "봄" }))], serverCtx: {}, userMessage: "봐 줘", generate });
    const assistant = seen[1].find((m) => m.role === "assistant");
    expect(assistant.toolCalls).toEqual([{ id: "g0", name: "look", arguments: {}, signature: "sig-0" }]);
  });
});

describe("멈춘 길로 나온 답의 사실 확인", () => {
  test("멈춘 길로 나온 답도 도구가 확정한 사실을 빠뜨리면 한 번 다시 쓰게 한다(#1475: 범위 수를 뒤집은 답)", async () => {
    const users = tool("search_users", async () => ({ summary: "교사", mustSay: [stated("교사 9명 중 이름에 「0」이 들어가지 않은 사람 5명: 가, 나, 다, 라, 마"), stated("교사 중 이 이름 조건에 맞지 않는 나머지 4명: 선생님01~04")] }));
    const call = { name: "search_users", arguments: { exclude: "0" } };
    const finals = [];
    const generate = async ({ forceFinal, messages }) => {
      if (!forceFinal) return { text: "", toolCalls: [{ id: `c${messages.length}`, ...call }] };
      finals.push(messages[messages.length - 1]?.content || "");
      return finals.length === 1
        ? { text: "교사 4명(선생님01~04) 모두 이름에 0이 들어가 있어 없습니다.", toolCalls: [] }
        : { text: "교사 9명 중 이름에 0이 들어가지 않은 사람은 5명입니다: 가, 나, 다, 라, 마. 나머지 4명은 선생님01~04입니다.", toolCalls: [] };
    };
    const result = await runAgentLoop({ tools: [users], serverCtx: {}, userMessage: "교사 중 이름에 0이 없는 사람", generate, maxToolSteps: 10 });
    expect(result.stop.rule).toBe("same_call");
    expect(finals).toHaveLength(2);
    expect(finals[1]).toContain("교사 9명 중");
    expect(result.text).toBe("교사 9명 중 이름에 0이 들어가지 않은 사람은 5명입니다: 가, 나, 다, 라, 마. 나머지 4명은 선생님01~04입니다.");
  });
});
