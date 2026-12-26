import editDocument from "../defs/editDocument.tool.js";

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
  test("앞 문서가 있는 채팅에만 실린다", () => {
    expect(editDocument.include({ mode: "chat", docOpen: true })).toBe(true);
    expect(editDocument.include({ mode: "chat" })).toBe(false);
  });
});
