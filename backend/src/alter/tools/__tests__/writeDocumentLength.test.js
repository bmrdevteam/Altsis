import tool from "../defs/writeDocument.tool.js";

const body = (n) => `# 갑신정변\n\n${"가나다라마바사아자차".repeat(n / 10)}`;
const ctx = () => ({ userMessage: "갑신정변 읽기 자료 써 줘. 600자쯤으로.", turnFacts: {}, user: { _id: "u1" } });

describe("write_document: 부탁한 글자 수(tc-lesson-levels)", () => {
  it("크게 벗어나면 센 값을 알려 한 번 돌려보내고, 두 번째는 받는다", async () => {
    const c = ctx();
    const first = await tool.handler(c, { title: "갑신정변", content: body(900) });
    expect(first.redo).toBe(true);
    expect(first.error).toContain("부탁한 분량은 600자인데 쓴 글은 900자입니다");
    expect((await tool.handler(c, { title: "갑신정변", content: body(900) })).draft).toBeTruthy();
  });
  it("맞는 분량은 바로 받는다", async () => {
    expect((await tool.handler(ctx(), { title: "갑신정변", content: body(610) })).draft).toBeTruthy();
  });
});
