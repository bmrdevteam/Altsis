/**
 * 에이전트가 열린 문서의 디자인을 지키는지(tools/lib/openDesign.js).
 */
import { DESIGNED, HEADING, WRITTEN } from "../../../../tests/fixtures/designedDocument.js";
import { designFact, keepMarks, marksFirst, openDesignNote, readOpenDesign, wearDesign } from "../lib/openDesign.js";

const ASK = "이 양식의 스타일을 유지하면서 환경 수업 계획안으로 만들어 주세요!";
const open = (content = DESIGNED) =>
  readOpenDesign({
    pageType: "document",
    openDoc: { title: "별 보는 밤", content },
    chatSnapshot: { items: [{ title: "별 보는 밤", fields: { 본문: content } }], totalCount: 1, isPartial: true },
  });
const turn = () => ({ docDesign: open().design, turnFacts: {}, pageContext: {} });
const doc = (content) => ({ text: "", draft: { kind: "document", title: "물길", content } });
const wear = (content, ctx, request) => wearDesign(doc(content), { ctx, facts: ctx.turnFacts, request }).draft;

test("화면의 본문을 번호 붙은 글로 바꾸고 원문은 모델에게 넘기지 않는다", () => {
  const { page, design } = open();
  expect(design).not.toBeNull();
  expect(page).not.toHaveProperty("openDoc");
  expect(page.chatSnapshot).toMatchObject({ isPartial: false, totalCount: 1 });
  expect(page.chatSnapshot.items[0].fields.본문).toContain("[[3]]\n## 목표");
  expect(JSON.stringify(page)).not.toContain("#7a1f5c");
});

test("꾸밈이 없는 문서면 화면 데이터가 그대로고 안내도 없다", () => {
  const { page, design } = open("# 회의록");
  expect(design).toBeNull();
  expect(page.chatSnapshot.items[0].fields.본문).toBe("# 회의록");
  expect(openDesignNote({ docDesign: design })).toBe("");
});

test("번호 없이 새로 쓰면 한 번만 돌려보낸다", () => {
  const ctx = turn();
  const plain = keepMarks(ctx, "# 물길\n\n| 항목 | 내용 |\n| --- | --- |\n| 대상 | 1학년 |");
  expect(marksFirst(ctx, ASK, plain.content, plain.marked)).toMatchObject({ redo: true });
  expect(marksFirst(ctx, ASK, plain.content, plain.marked)).toBeNull();
  const other = turn();
  expect(marksFirst(other, "상담 안내문 써 줘", plain.content, false)).toBeNull();
});

test("뒤의 검토가 글을 고쳐도 디자인을 입힌다", () => {
  const ctx = turn();
  const { content, marked } = keepMarks(ctx, WRITTEN);
  expect(marked).toBe(true);
  expect(designFact(ctx, ASK, content)).toContain("그대로 입혔습니다");
  const draft = wear(content.replace("장화를 가져옵니다", "장화와 수건을 가져옵니다"), ctx, ASK);
  expect(draft.dressed).toContain(HEADING(2, "차례"));
  expect(draft.dressed).toContain("장화와 수건을");
  expect(draft.content).not.toContain("style=");
});

test("편집 화면이 없어도 앞에서 입힌 디자인을 이어 간다", () => {
  const ctx = turn();
  const first = wear(keepMarks(ctx, WRITTEN).content, ctx, ASK);
  const later = { turnFacts: {}, pageContext: { priorDressed: first.dressed } };
  expect(wear(first.content.replace("발표하기", "전시하기"), later, "4차시를 전시로 바꿔 줘").dressed).toBe(first.dressed.replace("발표하기", "전시하기"));
});

test("열린 문서와 상관없는 글, 디자인을 빼 달라는 글, 문서가 아닌 초안에는 입히지 않는다", () => {
  const ctx = turn();
  expect(wear("# 상담 안내\n\n신청해 주세요.", ctx, "상담 안내문 써 줘")).not.toHaveProperty("dressed");
  expect(wear(keepMarks(ctx, WRITTEN).content, ctx, "디자인은 빼고 글만 줘")).not.toHaveProperty("dressed");
  const sheet = { kind: "sheet", content: WRITTEN };
  expect(wearDesign({ text: "", draft: sheet }, { ctx, facts: ctx.turnFacts, request: ASK }).draft).toEqual(sheet);
});

test("답에 섞인 번호를 뗀다", () => {
  expect(wearDesign({ text: "[[6]] 표를 채웠습니다.", draft: null }, { ctx: turn(), facts: {}, request: ASK })).toEqual({ text: "표를 채웠습니다.", draft: null });
});
