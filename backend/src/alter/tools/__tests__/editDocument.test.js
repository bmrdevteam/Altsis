import editDocument from "../defs/editDocument.tool.js";
import writeDocument from "../defs/writeDocument.tool.js";

const priorDoc = { title: "현장학습 계획안", content: "# 현장학습 계획안\n\n- 일시: 1월 중순\n- 이동: 버스\n\n## 준비물\n\n- 필기구" };
const ctxOf = (userMessage, extra = {}) => ({ priorDoc, userMessage, turnFacts: {}, now: "2026-12-27T00:00:00Z", ...extra });

describe("edit_document", () => {
  test("바꿀 곳만 바꾸고 끝에 붙이며 나머지는 글자 그대로 둔다", async () => {
    const out = await editDocument.handler(ctxOf("일시를 1월 14일로 바꾸고 안내 문구를 문서에 더해 줘"), {
      edits: [{ find: "일시: 1월 중순", replace: "일시: 2027년 1월 14일(목)" }],
      append: "## 안내\n\n늦지 않게 오세요.",
    });
    expect(out.draft.title).toBe(priorDoc.title);
    expect(out.draft.content).toBe(`${priorDoc.content.replace("1월 중순", "2027년 1월 14일(목)")}\n\n## 안내\n\n늦지 않게 오세요.`);
    expect(out.draft.writeMode).toBe("refine");
  });
  test("찾는 글이 없으면 아무것도 바꾸지 않고 다시 부르게 한다", async () => {
    const out = await editDocument.handler(ctxOf("이동을 기차로 바꿔 줘"), { edits: [{ find: "이동: 전철", replace: "이동: 기차" }] });
    expect(out.redo).toBe(true);
    expect(out.draft).toBeUndefined();
    expect(out.summary).toContain("지금 문서에 없음");
  });
  test("하나만 어긋나면 맞은 묶음은 넣어 두고 어긋난 것만 다시 받는다", async () => {
    const good = { find: "이동: 버스", replace: "이동: 기차" };
    const first = { edits: [good, { find: "- 연필", replace: "- 연필과 지우개" }], append: "## 안내" };
    const want = priorDoc.content.replace("버스", "기차").replace("- 필기구", "- 필기구와 물") + "\n\n## 안내";
    for (const again of [[{ find: "- 필기구", replace: "- 필기구와 물" }], [good, { find: "- 필기구", replace: "- 필기구와 물" }]]) {
      const ctx = ctxOf("이동과 준비물을 바꿔 줘");
      const miss = await editDocument.handler(ctx, first);
      expect(miss.draft).toBeUndefined();
      expect(miss.summary).toContain("2번째 묶음(- 연필)");
      expect(miss.summary).toContain("나머지는 이미 넣어 두었습니다");
      expect((await editDocument.handler(ctx, { edits: again })).draft.content).toBe(want);
    }
  });
  test("바꿀 글이 이 대화의 다른 문서에 있으면 그 문서를 고친다(ch-38a)", async () => {
    const others = [{ title: "1학기 일정", content: "# 1학기 일정\n\n- 체육대회 5.20" }];
    const ctx = ctxOf("체육대회를 한 주 뒤로 미뤄 줘. 버스도 기차로", { priorDoc: { ...priorDoc, others } });
    const out = await editDocument.handler(ctx, { edits: [{ find: "체육대회 5.20", replace: "체육대회 5.27" }] });
    expect(out.draft).toMatchObject({ title: "1학기 일정", content: "# 1학기 일정\n\n- 체육대회 5.27" });
    const back = await editDocument.handler(ctx, { edits: [{ find: "이동: 버스", replace: "이동: 기차" }] });
    expect(back.draft).toMatchObject({ title: priorDoc.title, content: priorDoc.content.replace("버스", "기차") });
    const more = await editDocument.handler(ctx, { edits: [{ find: "5.27", replace: "5.27(목)" }] });
    expect(more.draft.content).toContain("체육대회 5.27(목)");
  });
  test("여러 글을 모두 고치라면 제목을 적어 글마다 고치고, 남은 글을 알려 준다(#3223 90묶음)", async () => {
    const letter = (name) => ({ title: `${name} 안내`, content: `# ${name} 안내\n\n${name} 학생의 결과입니다.\n\n발행일 12월 30일` });
    const ctx = ctxOf("세 글 모두 발행일을 1월 4일로 바꿔 줘", { priorDoc: { ...letter("다온"), others: [letter("가온"), letter("라온")] } });
    const edits = [{ find: "발행일 12월 30일", replace: "발행일 1월 4일" }];
    const first = await editDocument.handler(ctx, { edits });
    expect(first.draft.title).toBe("다온 안내");
    expect(first.guide).toContain("「가온 안내」, 「라온 안내」");
    for (const name of ["가온", "라온"]) {
      const out = await editDocument.handler(ctx, { title: `${name} 안내`, edits });
      expect(out.draft).toMatchObject({ title: `${name} 안내`, content: letter(name).content.replace("12월 30일", "1월 4일") });
      if (name === "라온") expect(out.guide || "").not.toContain("같은 글이 든");
    }
    const none = await editDocument.handler(ctx, { title: "마온 안내", edits });
    expect(none.redo).toBe(true);
    expect(none.summary).toContain("「가온 안내」");
  });
  test("방금 넣은 고침을 다시 보내도 같은 글이 든 다른 문서를 고치지 않는다", async () => {
    const ctx = ctxOf("이동을 기차로 바꿔 줘", { priorDoc: { ...priorDoc, others: [{ title: "안내문", content: "# 안내문\n\n- 이동: 버스" }] } });
    const same = { edits: [{ find: "이동: 버스", replace: "이동: 기차" }] };
    await editDocument.handler(ctx, same);
    expect((await editDocument.handler(ctx, same)).draft?.title).not.toBe("안내문");
  });
  test("빈칸 수만 다르게 옮긴 곳은 찾아 바꾼다", async () => {
    const out = await editDocument.handler(ctxOf("이동을 기차로 바꿔 줘"), { edits: [{ find: "  - 이동:  버스\n", replace: "  - 이동: 기차\n" }] });
    expect(out.draft.content).toBe(priorDoc.content.replace("버스", "기차"));
  });
  test("같은 턴에 한 번 더 고치면 방금 고친 본문에 이어서 고친다", async () => {
    const ctx = ctxOf("이동을 기차로 바꿔 줘");
    await editDocument.handler(ctx, { edits: [{ find: "이동: 버스", replace: "이동: 기차" }] });
    const out = await editDocument.handler(ctx, { edits: [{ find: "이동: 기차", replace: "이동: 기차(왕복)" }] });
    expect(out.draft.content).toContain("이동: 기차(왕복)");
  });
  test("셈이 틀려 돌려보내도 바꾼 본문을 들고 있다", async () => {
    const ctx = ctxOf("예산 표를 문서에 넣어 줘");
    const first = await editDocument.handler(ctx, { append: "| 항목 | 금액 |\n|---|---|\n| 버스 | 300,000원 |\n| 간식 | 100,000원 |\n| 합계 | 500,000원 |" });
    expect(first.redo).toBe(true);
    const out = await editDocument.handler(ctx, { edits: [{ find: "500,000원", replace: "400,000원" }] });
    expect(out.draft.content).toContain("| 합계 | 400,000원 |");
  });
  test("돌려보낸 뒤 같은 고침을 다시 보내면 두 번 넣지 않고 카드를 낸다(fix3358a tc-doc-keep-values)", async () => {
    const plan = { title: "현장학습 준비 계획", content: "# 현장학습 준비 계획\n\n- 일시: 1월 중순\n\n| 시기 | 할 일 |\n|---|---|\n| 약 4주 전 | 버스 예약 |\n| 당일 | 출발 |" };
    const args = { edits: [{ find: "1월 중순", replace: "2027년 1월 14일(목)" }], append: "## 문의\n\n담임" };
    const ctx = ctxOf("날짜는 2027년 1월 14일로 잡아 줘", { priorDoc: plan });
    const first = await editDocument.handler(ctx, args);
    expect(first.redo).toBe(true);
    expect(first.summary).not.toContain("문서 전체로 다시");
    const again = await editDocument.handler(ctx, args);
    expect(again.draft.content).toBe(`${plan.content.replace("1월 중순", "2027년 1월 14일(목)")}\n\n## 문의\n\n담임`);
  });
  test("글자 수를 물은 턴이면 넣은 글을 세어 알린다(제목·번호·줄바꿈 빼고)", async () => {
    const edit = { append: "## 학생 안내\n\n1. 근거를 먼저 말해요.\n2. 끝까지 들어요." };
    const out = await editDocument.handler(ctxOf("안내 문구를 문서에 더하고 글자 수도 확인해 줘"), edit);
    expect(out.summary).toContain("공백 포함 19자, 공백 제외 16자");
    expect(out.summary).toContain("줄마다 공백 포함 11자, 8자");
    const moved = await editDocument.handler(ctxOf("준비물에 물을 더하고 글자 수도 알려 줘"), { edits: [{ find: "- 필기구", replace: "- 필기구\n- 마실 물" }] });
    expect(moved.summary).toContain("공백 포함 4자");
    expect((await editDocument.handler(ctxOf("안내 문구를 문서에 더해 줘"), edit)).summary).not.toContain("공백 포함");
  });
  test("앞 문서가 있는 채팅에만 실린다", () => {
    expect(editDocument.include({ mode: "chat", docOpen: true })).toBe(true);
    expect(editDocument.include({ mode: "chat" })).toBe(false);
  });
});

test("고친 값이 문서 이름에 있으면 카드 이름도 바꾸고, 한 턴에 두 번 고쳐도 같은 문서로 잇는다(ch-49a)", async () => {
  const doc = { title: "토론 수업안 - 탄산음료를 팔지 말아야 한다", content: "# 토론 수업안\n\n- 논제: 탄산음료를 팔지 말아야 한다\n- 시간: 50분" };
  const ctx = ctxOf("논제를 교복으로 바꾸고 45분으로 줄여 줘", { priorDoc: doc });
  const first = await editDocument.handler(ctx, { edits: [{ find: "탄산음료를 팔지 말아야 한다", replace: "교복을 없애야 한다" }] });
  expect(first.draft).toMatchObject({ title: "토론 수업안 - 교복을 없애야 한다", writeMode: "refine", revises: doc.title });
  const second = await editDocument.handler(ctx, { edits: [{ find: "50분", replace: "45분" }] });
  expect(second.draft).toMatchObject({ title: "토론 수업안 - 교복을 없애야 한다", writeMode: "refine" });
});

test("새 문서의 이름은 앞 문서의 차시 수로 고치지 않는다", async () => {
  const plan = { title: "글 쓰기 수업안 (2차시)", content: "# 글 쓰기 수업안\n\n- 차시: 2차시\n- 과목: 국어" };
  const ctx = ctxOf("2차시 활동지를 새 문서로 만들어 줘", { priorDoc: plan });
  const out = await writeDocument.handler(ctx, { title: "2차시 활동지", content: "# 활동지\n\n- 차시: 1차시와 이어지는 활동\n\n## 활동 1\n\n설명 방법 세 가지를 쓰시오." });
  expect(out.draft.title).toBe("2차시 활동지");
});
