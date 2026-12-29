/**
 * 에이전트가 열린 문서의 디자인을 지키는지(tools/lib/openDesign.js).
 */
import { DESIGNED, HEADING, WRITTEN } from "../../../../tests/fixtures/designedDocument.js";
import { designFact, keepMarks, marksFirst, openDesignNote, readOpenDesign, wearDesign } from "../lib/openDesign.js";

const open = (content = DESIGNED) =>
  readOpenDesign({
    pageType: "document",
    openDoc: { title: "별 보는 밤", content },
    chatSnapshot: { items: [{ title: "별 보는 밤", fields: { 본문: content } }], totalCount: 1, isPartial: true },
  });
const turn = () => ({ docDesign: open().design, turnFacts: {}, pageContext: {} });
const doc = (content) => ({ text: "", draft: { kind: "document", title: "물길", content } });
const wear = (content, ctx) => wearDesign(doc(content), { ctx, facts: ctx.turnFacts }).draft;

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
  const plain = keepMarks(ctx, "# 물길\n\n| 항목 | 내용 |\n| --- | --- |\n| 대상 | 1학년 |\n| 기간 | 3주 |");
  expect(marksFirst(ctx, plain.content, plain.marked)).toMatchObject({ redo: true });
  expect(marksFirst(ctx, plain.content, plain.marked)).toBeNull();
  // 그래도 번호가 없으면 꼴이 닮은 자리의 디자인을 입힌다
  expect(wear(plain.content, ctx).dressed).toContain("background-color: #fbeef6");
});

test("뒤의 검토가 글을 고쳐도 디자인을 입힌다", () => {
  const ctx = turn();
  const { content, marked } = keepMarks(ctx, WRITTEN);
  expect(marked).toBe(true);
  expect(designFact(ctx, content)).toContain("그대로 입혔습니다");
  const draft = wear(content.replace("장화를 가져옵니다", "장화와 수건을 가져옵니다"), ctx);
  expect(draft.dressed).toContain(HEADING(2, "차례"));
  expect(draft.dressed).toContain("장화와 수건을");
  expect(draft.content).not.toContain("style=");
});

test("편집 화면이 없어도 앞에서 입힌 디자인을 이어 간다", () => {
  const ctx = turn();
  const first = wear(keepMarks(ctx, WRITTEN).content, ctx);
  const later = { turnFacts: {}, pageContext: { priorDressed: first.dressed } };
  expect(wear(first.content.replace("발표하기", "전시하기"), later).dressed).toBe(first.dressed.replace("발표하기", "전시하기"));
});

test("모델이 0번으로 쓴 글, 꾸밈 없는 앞 문서를 고친 글, 문서가 아닌 초안에는 입히지 않는다", () => {
  const ctx = turn();
  const plain = keepMarks(ctx, "[[0]]\n# 상담 안내\n\n신청해 주세요.");
  expect(marksFirst(ctx, plain.content, plain.marked)).toBeNull();
  expect(designFact(ctx, plain.content)).toBe("");
  expect(wear(plain.content, ctx)).toEqual({ kind: "document", title: "물길", content: "# 상담 안내\n\n신청해 주세요." });

  const later = { ...turn(), priorDoc: { title: "상담", content: plain.content } };
  const edited = plain.content.replace("신청해", "꼭 신청해");
  expect(marksFirst(later, edited, false)).toBeNull();
  expect(wear(edited, later)).not.toHaveProperty("dressed");

  const sheet = { kind: "sheet", content: WRITTEN };
  expect(wearDesign({ text: "", draft: sheet }, { ctx: turn(), facts: {} }).draft).toEqual(sheet);
});

test("답에 섞인 번호를 뗀다", () => {
  expect(wearDesign({ text: "[[6]] 표를 채웠습니다.", draft: null }, { ctx: turn(), facts: {} })).toEqual({ text: "표를 채웠습니다.", draft: null });
});

test("스킬이 새 스타일을 입혔거나 디자인을 뺀 초안에는 열린 문서의 디자인을 다시 입히지 않는다", () => {
  const { content } = keepMarks(turn(), WRITTEN);
  const restyled = { kind: "document", writeMode: "refine", content, look: "apricot", doc: { title: "물길", blocks: [] } };
  const plain = { kind: "document", writeMode: "refine", content };
  [restyled, plain].forEach((draft) => expect(wearDesign({ text: "", draft }, { ctx: turn(), facts: {} }).draft).toEqual(draft));
});
