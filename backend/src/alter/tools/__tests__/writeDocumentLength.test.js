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

describe("write_document: 정답 번호와 정답 값(tc-test-partial)", () => {
  it("보기와 어긋난 정답표는 한 번 돌려보낸다", async () => {
    const c = { userMessage: "형성평가 문서로 만들어 줘", turnFacts: {}, user: { _id: "u1" } };
    const content = "# 형성평가\n\n**1번.** 어떤 수는?\n\n① 2 ② 3 ③ 4 ④ 5 ⑤ 6\n\n| 1번 | ④ (4) | x=4 |";
    const first = await tool.handler(c, { title: "형성평가", content });
    expect(first.redo).toBe(true);
    expect(first.error).toContain("1번 정답 번호 ④");
    expect((await tool.handler(c, { title: "형성평가", content })).draft).toBeTruthy();
  });
});

describe("write_document: 이름이나 본문이 빈 채로 옴(of-unit-plan)", () => {
  const plain = (over = {}) => ({ userMessage: "수업 계획 문서로 만들어 줘", turnFacts: {}, user: { _id: "u1" }, ...over });
  it("이름만 비었으면 본문의 큰 제목으로 바로 만든다", async () => {
    expect((await tool.handler(plain(), { content: "# **상태 변화** 수업 계획\n\n본문" })).draft.title).toBe("상태 변화 수업 계획");
    expect((await tool.handler(plain(), { content: "## 1. 목표\n\n본문" })).draft.title).toBe("1. 목표");
  });
  it("고치던 문서면 그 이름을 쓰되, 새 큰 제목이 있으면 그것을 쓴다", async () => {
    const priorDoc = { title: "형성평가", content: "## 1. 문항\n\n어떤 수는?" };
    expect((await tool.handler(plain({ priorDoc }), { content: "## 1. 문항\n\n어떤 수는? 3" })).draft.title).toBe("형성평가");
    expect((await tool.handler(plain({ priorDoc }), { content: "# 학부모 안내문\n\n안녕하세요" })).draft.title).toBe("학부모 안내문");
  });
  it("본문이 비었으면 무엇이 비었고 어떤 칸이 왔는지 알린다", async () => {
    const out = await tool.handler(plain(), { title: "계획", body: "글" });
    expect(out.draft).toBeUndefined();
    expect(out.error).toContain("본문(content) 칸이 비었습니다. 받은 칸: title, body");
    expect((await tool.handler(plain(), {})).error).toContain("받은 칸: 없음");
  });
});
