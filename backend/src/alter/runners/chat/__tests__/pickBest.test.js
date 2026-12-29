import { applyFixes, runBest, secondTryCtx, shown, triesTwice } from "../pickBest.js";
import { depsForMode } from "../../../agent/runAlterAgent.js";
import { dropCard } from "../../../tools/lib/openCardRevise.js";
import { issueCard, loadRecord, resetConfirmationStore } from "../../../skills/confirmationStore.js";
import { listOpenTasks } from "../../../skills/taskStore.js";

const turn = (text, extra = {}) => ({ text, usage: { totalTokens: 10 }, cost: [], ...extra });
const best = (results, reply, drop) => {
  const seen = [];
  const run = async (first) => results[first ? 0 : 1]();
  const complete = async (req) => {
    seen.push(req.messages[0].content);
    return { text: reply, usage: { totalTokens: 5, promptTokens: 4, candidatesTokens: 1 } };
  };
  return { seen, out: runBest({ run, message: "표로 줘", history: [{ role: "user", content: "가온 80점" }], complete, drop }) };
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
  it("첫째만 오류면 둘째를, 둘 다 오류면 첫째의 오류를 낸다", async () => {
    const fail = (name) => () => {
      throw new Error(name);
    };
    expect((await best([fail("x"), () => turn("둘")], "선택: 가").out).text).toBe("둘");
    await expect(best([fail("x"), fail("y")], "선택: 가").out).rejects.toThrow("x");
  });
  it("고르지 않은 쪽의 카드만 버린다", async () => {
    const lost = [];
    const drop = async (one) => lost.push(one.confirmation.id);
    const card = (id) => () => turn(id, { confirmation: { id, summary: id } });
    expect((await best([card("c1"), card("c2")], "선택: 나", drop).out).confirmation.id).toBe("c2");
    expect(lost).toEqual(["c1"]);
  });
  it("그림이나 바깥 도구를 쓴 턴은 견주지 않고 첫째를 낸다", async () => {
    const { out, seen } = best([() => turn("그림", { toolNames: ["generate_image"] }), () => turn("둘")], "선택: 나");
    expect((await out).text).toBe("그림");
    expect(seen).toEqual([]);
    const ctx = { academy: { imageGenEnabled: true }, externalTools: [{ tool: "a" }] };
    expect(depsForMode("chat", ctx)).toMatchObject({ imageGenEnabled: true, externalToolCount: 1 });
    expect(depsForMode("chat", secondTryCtx(ctx))).toMatchObject({ imageGenEnabled: false, externalToolCount: 0 });
  });
  it("누르지 않은 앞 카드가 있거나 서버가 카드 상태를 실은 턴은 한 번만 한다", () => {
    const openCard = { id: "c1", items: [{ toolName: "write_post", input: {} }] };
    expect(triesTwice({ ctx: {}, input: {} })).toBe(true);
    expect(triesTwice({ ctx: { pageContext: { openCard } }, input: {} })).toBe(false);
    expect(triesTwice({ ctx: { pageContext: { openCard: { ...openCard, cancelled: true } } }, input: {} })).toBe(true);
    expect(triesTwice({ ctx: {}, input: { writeTurn: {} } })).toBe(false);
  });
  it("버린 카드는 누를 수 없고 진행 중 작업에도 남지 않는다", async () => {
    resetConfirmationStore();
    const plan = { id: "p1", state: "open", expiresAt: new Date(Date.now() + 60000).toISOString(), steps: [{ n: 1, purpose: "글 올리기", status: "pending" }] };
    const card = await issueCard({ academyId: "a", ctx: { user: { _id: "u" } }, skillId: "write_post", stage: "before_execute", request: "올려 줘", summary: "글", title: "글", payload: { kind: "tool", plan } });
    expect(await listOpenTasks("a", "u")).toHaveLength(1);
    await dropCard("a", card.id);
    expect(await loadRecord("a", card.id)).toMatchObject({ consumed: true, status: "cancelled" });
    expect(await listOpenTasks("a", "u")).toEqual([]);
    resetConfirmationStore();
  });
  it("고르는 모델이 적은 고칠 곳을 고른 쪽의 답과 문서에만, 한 번 나오는 곳만 바꾼다", async () => {
    const doc = (content, extra = {}) => ({ kind: "document", title: "알림", content, ...extra });
    const reply = "가: 합계가 틀림\n<fix><old>합계 90</old><new>합계 100</new></fix>\n<fix><old>점</old><new>x</new></fix>\n선택: 나";
    const { out } = best([() => turn("합계 90"), () => turn("합계 90입니다. 40점, 60점", { draft: doc("합계 90", { earlier: [doc("앞 합계 90")] }) })], reply);
    expect(await out).toMatchObject({ text: "합계 100입니다. 40점, 60점", draft: { content: "합계 100", earlier: [{ content: "앞 합계 100" }] } });
  });
  it("고칠 곳이 너무 길면 쓰지 않고, 카드는 그대로 둔다", async () => {
    const long = `<fix><old>하나</old><new>${"가".repeat(1300)}</new></fix>\n선택: 가`;
    expect((await best([() => turn("하나"), () => turn("둘")], long).out).text).toBe("하나");
    expect(applyFixes({ text: "a", confirmation: { summary: "a" } }, [{ from: "a", to: "b" }])).toEqual({ text: "b", draft: undefined, confirmation: { summary: "a" } });
  });
});
