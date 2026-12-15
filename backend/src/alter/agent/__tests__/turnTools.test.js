import { runAlterAgent } from "../runAlterAgent.js";
import { OPEN_WORK } from "../turnTools.js";
import { liveToolSet } from "../../../services/alterLiveTools.js";

const usage = { promptTokens: 1, candidatesTokens: 1, thoughtsTokens: 0, totalTokens: 2 };

// 갈래를 놓친 말("오늘 할 일 정리해 줘")에 모델이 결재 갈래를 열면, 다음 모델 호출에 결재 도구가 실린다(#872).
const turnWith = async (message, calls) => {
  const offered = [];
  const systems = [];
  let step = 0;
  const result = await runAlterAgent({
    ctx: { academy: {}, user: { auth: "admin" }, registration: { role: "teacher" } },
    input: { message, now: new Date("2026-12-15T01:00:00Z") },
    mode: "chat",
    provider: {
      async generate(turn) {
        offered.push((turn.tools || []).map((tool) => tool.name));
        systems.push(turn.systemInstruction || "");
        const call = calls[step];
        step += 1;
        if (call && !turn.forceFinal) return { text: "", toolCalls: [call], usage };
        return { text: "확인했습니다.", toolCalls: [], usage };
      },
    },
  });
  return { offered, systems, result };
};

describe("open_work: 놓친 갈래를 턴 중에 연다", () => {
  test("닫힌 갈래의 도구는 처음엔 없고, open_work 뒤 다음 호출부터 실린다", async () => {
    const { offered, systems } = await turnWith("오늘 할 일 정리해 줘", [{ name: OPEN_WORK, arguments: { family: "approval" } }]);
    expect(offered[0]).toContain(OPEN_WORK);
    expect(offered[0]).not.toContain("decide_approvals");
    expect(offered[1]).toContain("decide_approvals");
    expect(systems[1]).toContain("decide_approvals");
  });

  test("결재를 말한 턴은 처음부터 결재 도구가 실린다(open_work가 필요 없다)", async () => {
    const { offered } = await turnWith("결재 대기 문서 승인해 줘", []);
    expect(offered[0]).toContain("decide_approvals");
  });

  test("없는 갈래 이름은 도구를 더하지 않는다", async () => {
    const { offered } = await turnWith("오늘 할 일 정리해 줘", [{ name: OPEN_WORK, arguments: { family: "nope" } }]);
    expect(offered[1]).toEqual(offered[0]);
  });
});

describe("liveToolSet", () => {
  test("배열이 늘면 이름 찾기·정의·프롬프트를 다시 만든다", () => {
    const tools = [{ name: "a", parameters: { type: "object" } }];
    let built = 0;
    const live = liveToolSet(tools, (list) => {
      built += 1;
      return list.map((tool) => tool.name).join(",");
    });
    expect(live().systemBase).toBe("a");
    expect(live().toolDefs.map((tool) => tool.name)).toEqual(["a"]);
    tools.push({ name: "b", parameters: { type: "object" } });
    expect(live().systemBase).toBe("a,b");
    expect(live().byName.has("b")).toBe(true);
    expect(built).toBe(2);
  });
});
