import { runBest, shown } from "../pickBest.js";

const turn = (text, extra = {}) => ({ text, usage: { totalTokens: 10 }, cost: [], ...extra });
const best = (results, reply) => {
  const seen = [];
  const run = async (first) => results[first ? 0 : 1]();
  const complete = async (req) => {
    seen.push(req.messages[0].content);
    return { text: reply, usage: { totalTokens: 5, promptTokens: 4, candidatesTokens: 1 } };
  };
  return { seen, out: runBest({ run, message: "표로 줘", history: [{ role: "user", content: "가온 80점" }], complete }) };
};

describe("두 번 해 보고 나은 쪽 고르기", () => {
  it("고른 쪽을 내고 쓴 양을 모두 더한다", async () => {
    const { out, seen } = best([() => turn("하나"), () => turn("둘")], "가: 틀림\n나: 맞음\n**선택: 나**");
    expect(await out).toMatchObject({ text: "둘", usage: { totalTokens: 25 } });
    expect(seen[0]).toContain("가온 80점");
  });
  it("못 고르거나 둘째가 오류면 첫째를 낸다", async () => {
    expect((await best([() => turn("하나"), () => turn("둘")], "모르겠음").out).text).toBe("하나");
    expect((await best([() => turn("하나"), () => { throw new Error("x"); }], "선택: 나").out).text).toBe("하나");
  });
  it("둘이 같으면 고르는 모델을 부르지 않는다", async () => {
    const { out, seen } = best([() => turn("같음"), () => turn("같음")], "선택: 나");
    expect((await out).text).toBe("같음");
    expect(seen).toEqual([]);
  });
  it("함께 만든 앞 문서와 카드도 견준다", () => {
    const text = shown({ text: "답", draft: { title: "둘째", content: "나", earlier: [{ title: "첫째", content: "가" }] }, confirmation: { summary: "일정 추가" } });
    for (const one of ["첫째", "둘째", "일정 추가"]) expect(text).toContain(one);
  });
});
