import { runRefined } from "../secondLook.js";

const draft = (text) => ({ text, usage: { promptTokens: 10, candidatesTokens: 5 } });
const ask = { message: "학부모께 보낼 글 써 줘. 준비물도 넣어 줘", history: [] };

describe("흠을 알고 다시 쓰기", () => {
  test("흠이 없다고 하면 한 번만 쓴다", async () => {
    const run = jest.fn(async () => draft("첫 글"));
    const out = await runRefined({ ...ask, run, complete: async () => ({ text: "없음." }) });
    expect(out.text).toBe("첫 글");
    expect(run).toHaveBeenCalledTimes(1);
  });

  test("짚은 흠과 먼저 쓴 글을 싣고 다시 쓰며, 나은 쪽을 내고 쓴 양을 모두 센다", async () => {
    const notes = [];
    const run = async (note) => {
      notes.push(note);
      return draft(note ? "준비물까지 넣은 글" : "첫 글");
    };
    const replies = ["끝 — 준비물이 없음 — 준비물 줄을 넣기", "선택: 나"];
    const complete = async () => ({ text: replies.shift(), usage: { promptTokens: 1, candidatesTokens: 1 } });
    const out = await runRefined({ ...ask, run, complete });
    expect(out.text).toBe("준비물까지 넣은 글");
    expect(notes[1]).toContain("준비물이 없음");
    expect(notes[1]).toContain("첫 글");
    expect(out.tokenUsage.promptTokens).toBe(22);
  });

  test("다시 쓰다 실패하거나 고친 쪽이 못하면 먼저 쓴 것을 낸다", async () => {
    const failing = async (note) => {
      if (note) throw new Error("x");
      return draft("첫 글");
    };
    expect((await runRefined({ ...ask, run: failing, complete: async () => ({ text: "흠" }) })).text).toBe("첫 글");
    const replies = ["흠", "선택: 가"];
    const out = await runRefined({ ...ask, run: async (note) => draft(note ? "나빠진 글" : "첫 글"), complete: async () => ({ text: replies.shift() }) });
    expect(out.text).toBe("첫 글");
  });
});
