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
  it("앞 문서 이름 그대로 왔는데 본문 첫 제목이 같은 일의 다른 문서면 그 제목을 쓴다(tc-draft-result)", async () => {
    const priorDoc = { title: "독서 캠프 운영 계획", content: "## 개요\n\n독서 캠프를 운영합니다." };
    const named = async (content, title = priorDoc.title) => (await tool.handler(plain({ priorDoc, userMessage: "결과 보고서로 써 줘" }), { title, content })).draft.title;
    expect(await named("## 독서 캠프 결과 보고\n\n29명이 참가했습니다.")).toBe("독서 캠프 결과 보고");
    // 본문에 큰 제목이 없으면 앞 문서 이름의 끝만 바꾼다(teacher21).
    expect(await named("## 개요\n\n독서 캠프를 운영했습니다.")).toBe("독서 캠프 결과 보고");
    expect(await named("## 1. 독서 캠프 결과\n\n29명")).toBe("독서 캠프 결과 보고");
    expect(await named("## 독서 캠프 결과 보고\n\n29명", "캠프 마무리")).toBe("캠프 마무리");
  });
  it("본문이 비었으면 무엇이 비었고 어떤 칸이 왔는지 알린다", async () => {
    const out = await tool.handler(plain(), { title: "계획", body: "글" });
    expect(out.draft).toBeUndefined();
    expect(out.error).toContain("본문(content) 칸이 비었습니다. 받은 칸: title, body");
    expect((await tool.handler(plain(), {})).error).toContain("받은 칸: 없음");
  });
});

describe("write_document: 전체를 더 짧게(tc-doc-keep-values)", () => {
  const rows = (n) => `# 체험 준비\n\n${Array.from({ length: n }, (_, i) => `| ${i} | 가나다라마바사아자차가나다라마바사아자차 |`).join("\n")}`;
  const turn = (userMessage) => ({ userMessage, turnFacts: {}, user: { _id: "u1" }, priorDoc: { title: "체험 준비", content: rows(40) } });
  it("거의 그대로면 두 글의 길이를 알려 한 번 돌려보낸다", async () => {
    const c = turn("전체를 더 짧게 줄이고 표로 정리해 줘.");
    const first = await tool.handler(c, { title: "체험 준비", content: rows(38) });
    expect(first.redo).toBe(true);
    expect(first.error).toMatch(/앞 문서 \d+자가 \d+자로 거의 그대로/);
    expect((await tool.handler(c, { title: "체험 준비", content: rows(38) })).draft).toBeTruthy();
  });
  it("이미 줄인 글을 조금 고쳐 다시 내면 또 줄이라고 하지 않는다", async () => {
    const c = turn("전체를 더 짧게 줄이고 표로 정리해 줘.");
    expect((await tool.handler(c, { title: "체험 준비", content: rows(24) })).draft).toBeTruthy();
    expect((await tool.handler(c, { title: "체험 준비", content: rows(23) })).draft).toBeTruthy();
  });
  it("줄인 턴에는 앞 글자 수도 알려, 돌려보낸 글의 글자 수를 전하지 않게 한다", async () => {
    const c = turn("전체를 더 짧게 줄이고 표로 정리해 줘.");
    const was = c.priorDoc.content.length.toLocaleString("ko-KR");
    expect((await tool.handler(c, { title: "체험 준비", content: rows(20) })).summary).toContain(`앞 문서는 ${was}자였습니다`);
    const plainEdit = await tool.handler(turn("제목 아래에 담당 부서를 추가해 줘."), { title: "체험 준비", content: `${rows(40)}\n담당: 교무부` });
    expect(plainEdit.summary).not.toContain("앞 문서는");
  });
  it("줄이느라 없어진 항목을 되살려 다시 쓰라고 하지 않고, 답에서 밝히게만 한다", async () => {
    const prior = `${rows(40)}\n\n## 사후 활동\n\n소감문을 씁니다.`;
    const ask = async (message) => {
      const { summary, guide } = await tool.handler({ ...turn(message), priorDoc: { title: "체험 준비", content: prior } }, { title: "체험 준비", content: rows(24) });
      return `${summary}\n${guide}`; // 다시 쓰라는 말은 데이터 칸 밖에 싣는다(agent/toolGuide.js)
    };
    const shorter = await ask("전체를 더 짧게 줄여 줘");
    expect(shorter).toContain("「사후 활동」 부분이 없어졌습니다");
    expect(shorter).toContain("답에서 숨기지 마세요");
    expect(shorter).not.toContain("되살려");
    expect(await ask("날짜를 14일로 바꿔 줘")).toContain("되살려");
  });
  it("한 장으로 줄여 달라는데 한 장 반이면 넘친 만큼을 알려 한 번 돌려보낸다(ch-14b)", async () => {
    const onePage = () => ({ ...turn("한 장으로 줄여 줘"), priorDoc: { title: "체험 준비", content: rows(130) } });
    const c = onePage();
    const first = await tool.handler(c, { title: "체험 준비", content: rows(35) });
    expect(first).toMatchObject({ redo: true, error: expect.stringMatching(/인쇄하면 1\.\d장쯤입니다\. \d+줄만 더 덜어/) });
    expect((await tool.handler(c, { title: "체험 준비", content: rows(35) })).draft).toBeTruthy();
    expect((await tool.handler(onePage(), { title: "체험 준비", content: rows(25) })).draft).toBeTruthy();
  });
  it("정말 줄였거나, 문체나 값만 줄이라는 말이면 바로 받는다", async () => {
    expect((await tool.handler(turn("더 짧게 줄여 줘"), { title: "체험 준비", content: rows(24) })).draft).toBeTruthy();
    expect((await tool.handler(turn("문장은 짧게 바꿔 줘"), { title: "체험 준비", content: rows(38) })).draft).toBeTruthy();
    expect((await tool.handler(turn("버스를 4대로 줄이고 다시 써 줘"), { title: "체험 준비", content: rows(38) })).draft).toBeTruthy();
  });
});

describe("write_document: 계획표의 이미 지난 날짜(tc-doc-keep-values)", () => {
  const plan = (day) => `# 체험 준비\n\n| 날짜 | 할 일 |\n|---|---|\n| ${day} | 버스 예약 |\n| 1/14(목) | 실시 |`;
  const turn = () => ({ userMessage: "체험 준비 문서 써 줘", turnFacts: {}, user: { _id: "u1" }, now: "2026-12-27T03:00:00Z" });
  it("지난 날에 잡은 준비는 한 번 돌려보내고, 두 번째는 받는다", async () => {
    const c = turn();
    const first = await tool.handler(c, { title: "체험학습 준비 계획", content: plan("12/5(토)") });
    expect(first.redo).toBe(true);
    expect(first.error).toContain("12월 5일(토)");
    expect((await tool.handler(c, { title: "체험학습 준비 계획", content: plan("12/5(토)") })).draft).toBeTruthy();
  });
  it("남은 날로 짠 계획과, 계획이 아닌 기록은 바로 받는다", async () => {
    expect((await tool.handler(turn(), { title: "체험학습 준비 계획", content: plan("12/28(월)") })).draft).toBeTruthy();
    expect((await tool.handler(turn(), { title: "체험학습 회의록", content: plan("12/5(토)") })).draft).toBeTruthy();
  });
});

it("요일 칸이 달력과 어긋난 주간 계획표는 한 번 돌려보낸다(of-week-plan-real)", async () => {
  const c = { userMessage: "다음 주 업무 계획을 문서로 만들어 줘", turnFacts: {}, user: { _id: "u1" }, now: "2026-12-28T03:00:00Z" };
  const content = "# 계획\n\n| 요일 | 날짜 |\n|---|---|\n| 일 | 1/4 |\n| 월 | 1/5 |";
  const first = await tool.handler(c, { title: "계획", content });
  expect(first.redo).toBe(true);
  expect(first.error).toContain("1/4: 일요일로 적혔는데 2027년 달력으로 월요일");
  expect((await tool.handler(c, { title: "계획", content })).draft).toBeTruthy();
});

it("이름만 되풀이한 본문은 받지 않는다(ch-07a: placeholder 카드)", async () => {
  const c = { userMessage: "정산 보고서 써 줘", turnFacts: {}, user: { _id: "u1" } };
  const out = await tool.handler(c, { title: "placeholder", content: "placeholder" });
  expect(out.draft).toBeUndefined();
  expect(out.error).toContain("본문(content)");
});

describe("write_document: 다 쓴 문서 뒤에 온 토막(ch-08d·31b·52a·55a)", () => {
  const full = `# 회의록\n\n## 결정\n\n${"책 교환 행사를 열기로 했다. ".repeat(30)}`;
  const turn = () => ({ userMessage: "회의록 써 줘", turnFacts: {}, user: { _id: "u1" } });

  it("같은 이름의 토막은 다 쓴 카드를 덮지 않고, 다시 쓰라고도 하지 않는다", async () => {
    for (const stub of ["placeholder", "위와 같음", "회의록"]) {
      const c = turn();
      const first = await tool.handler(c, { title: "회의록", content: full });
      expect(first.draft).toBeTruthy();
      const out = await tool.handler(c, { title: "회의록", content: stub });
      expect(out.draft).toBeUndefined();
      expect(out.error).toBeUndefined();
      expect(c.turnFacts.docNow.content).toContain("책 교환 행사");
    }
  });
  it("다른 이름의 짧은 문서와, 토막 뒤에 온 진짜 문서는 받는다", async () => {
    const c = turn();
    await tool.handler(c, { title: "회의록", content: full });
    expect((await tool.handler(c, { title: "급식 당번 메모", content: "이번 주 급식 당번은 2모둠입니다." })).draft).toBeTruthy();
    const late = turn();
    expect((await tool.handler(late, { title: "회의록", content: "placeholder" })).error).toContain("본문(content)");
    expect((await tool.handler(late, { title: "회의록", content: full })).draft).toBeTruthy();
  });
});
