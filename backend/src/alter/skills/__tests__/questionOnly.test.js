import { asksToWrite, isQuestionWithoutWriting, namesDocumentKind, onlyAsks } from "../../routing/rules/intent.js";
import writeDocument from "../../tools/defs/writeDocument.tool.js";

describe("묻기만 한 말과 쓰라는 말", () => {
  test("이미 만든 글에 대해 묻는 말은 쓰라는 말이 아니다", () => {
    expect(isQuestionWithoutWriting("이거 PDF로도 받을 수 있어?")).toBe(true);
    expect(isQuestionWithoutWriting("어디에 넣었나요?")).toBe(true);
    expect(isQuestionWithoutWriting("이거 영어로 번역해 줄 수 있어?")).toBe(false);
    expect(isQuestionWithoutWriting("좀 더 짧게 줄여 줘")).toBe(false);
    expect(isQuestionWithoutWriting("회의록 써 줄래?")).toBe(false);
    expect(asksToWrite("Can you rewrite it shorter?")).toBe(true);
  });

  test("문서 종류를 말하는가", () => {
    expect(namesDocumentKind("가정통신문 써 줘")).toBe(true);
    expect(namesDocumentKind("Write a short notice")).toBe(true);
    expect(namesDocumentKind("송년 인사 문자 한 줄만")).toBe(false);
  });

  test("앞 초안이 있는 대화에서 묻기만 하면 문서를 다시 쓰지 않는다(2026-12-11 실측)", async () => {
    const args = { title: "공개수업 안내", content: "학부모님께 공개수업을 안내합니다." };
    const asked = await writeDocument.handler(
      { priorDraft: true, userMessage: "이거 PDF로도 받을 수 있어?" },
      args
    );
    expect(asked.draft).toBeUndefined();
    expect(asked.summary).toContain("문서를 다시 쓰지 말고");
    const fresh = await writeDocument.handler({ priorDraft: false, userMessage: "안내문 하나 부탁해도 될까요?" }, args);
    expect(fresh.draft.kind).toBe("document");
    const rewrite = await writeDocument.handler({ priorDraft: true, userMessage: "3줄로 줄여 줄래?" }, args);
    expect(rewrite.draft.kind).toBe("document");
  });

  test("물음 옆에 시키는 문장이 있으면 낱말 목록에 없는 말이어도 문서를 막지 않는다(2026-12-29 ch-38a·ch-40a)", async () => {
    expect(onlyAsks("나 얼마 돌려받아? 정산서도 카드로 낸 것, 내가 먼저 낸 것으로 나눠 줘.")).toBe(false);
    expect(onlyAsks("체육대회는 한 주 뒤로 미뤄. 축제는 지금 날짜가 맞나?")).toBe(false);
    expect(onlyAsks("네 번만 8,000장이래.\n그럼 어디가 제일 싸?")).toBe(false);
    expect(onlyAsks("이거 PDF로도 받을 수 있어? 어디서 받아?")).toBe(true);
    const args = { title: "수련회 정산서", content: "# 수련회 정산서\n\n학교 카드로 낸 것과 먼저 낸 것을 나누었습니다." };
    const split = await writeDocument.handler({ priorDraft: true, turnFacts: {}, userMessage: "나 얼마 돌려받아? 정산서도 나눠 줘." }, args);
    expect(split.draft.kind).toBe("document");
  });

  test("묻기만 한 말로 보고 막는 것은 한 번뿐이고, 고리가 같은 인자의 두 번째 호출을 막지 않게 redo를 단다", async () => {
    const args = { title: "공개수업 안내", content: "학부모님께 공개수업을 안내합니다." };
    const ctx = { priorDraft: true, turnFacts: {}, userMessage: "이거 두 쪽으로 될까?" };
    const first = await writeDocument.handler(ctx, args);
    expect(first).toMatchObject({ redo: true, readOnly: true });
    expect(first.error).toBeUndefined();
    expect((await writeDocument.handler(ctx, args)).draft.kind).toBe("document");
  });
});
