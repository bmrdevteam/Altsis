import { runAgentLoop } from "../../../services/alterAgentProtocol.js";

const CLOSING = "「광합성」 발표 5쪽을 만들었습니다. 넣을 보드를 골라 주세요.";

const loop = async (turns) => {
  const asked = [];
  const tool = (name, result) => ({ name, label: name, readOnly: true, parameters: { type: "object" }, description: "", execute: async () => result });
  const rest = [...turns];
  const generate = async ({ messages }) => {
    asked.push(messages);
    return rest.length ? { text: "", toolCalls: rest.shift().map((name, at) => ({ id: `c${asked.length}${at}`, name, arguments: {} })) } : { text: "모델이 쓴 답입니다.", toolCalls: [] };
  };
  const made = tool("use_skill", { summary: "만들었습니다.", closing: CLOSING, draft: { kind: "deck", title: "광합성" } });
  const result = await runAgentLoop({ tools: [made, tool("get_my_todos", { summary: "없음" })], serverCtx: {}, userMessage: "광합성 발표 만들어 줘", generate });
  return { text: result.text, made: result.made, draft: result.draft, calls: asked.length, seen: JSON.stringify(asked) };
};

describe("초안과 저장 카드가 함께 있는 턴", () => {
  const card = (id, stage) => ({ id, stage, title: id });
  const turn = async (order) => {
    const made = {
      save: { summary: "카드", confirmation: card("일정 추가", "before_execute") },
      draft: { summary: "초안", draft: { kind: "document", title: "안내문" }, confirmation: card("문서", "before_apply") },
    };
    const tools = Object.entries(made).map(([name, result]) => ({ name, label: name, readOnly: false, parameters: { type: "object" }, description: "", execute: async () => result }));
    const rest = [...order];
    const generate = async () => (rest.length ? { text: "", toolCalls: [{ id: `c${rest.length}`, name: rest.shift(), arguments: {} }] } : { text: "둘 다 준비했습니다.", toolCalls: [] });
    return runAgentLoop({ tools, serverCtx: {}, userMessage: "일정 넣고 안내문도 써 줘", generate });
  };

  test("초안의 반영 확인은 순서와 상관없이 저장 카드를 밀어내지 않는다", async () => {
    for (const order of [["save", "draft"], ["draft", "save"]]) {
      const out = await turn(order);
      expect(out.confirmation.id).toBe("일정 추가");
      expect(out.draft.title).toBe("안내문");
    }
  });
});

describe("초안 하나로 끝나는 턴", () => {
  test("모델을 다시 부르지 않고 도구가 준 답으로 끝낸다", async () => {
    expect(await loop([["use_skill"]])).toMatchObject({ text: CLOSING, made: true, calls: 1, draft: { title: "광합성" } });
  });

  test("다른 도구도 불렀으면 모델이 답을 쓰고, 끝내는 말은 모델에 보이지 않는다", async () => {
    for (const turns of [[["use_skill", "get_my_todos"]], [["get_my_todos"], ["use_skill"]]]) {
      const out = await loop(turns);
      expect(out.text).toBe("모델이 쓴 답입니다.");
      expect(out.made).toBeUndefined();
      expect(out.seen).not.toContain("넣을 보드를 골라");
    }
  });
});
