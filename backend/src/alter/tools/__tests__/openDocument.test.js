/** 에이전트의 「문서」 스킬이 편집 화면에 열린 글을 받는지(tools/lib/openDocument.js). */
import { DESIGNED } from "../../../../tests/fixtures/designedDocument.js";
import { openDocumentOf, restyleNote, withOpenDocument } from "../lib/openDocument.js";
import { readOpenDesign } from "../lib/openDesign.js";

const openDoc = { title: "별 보는 밤", content: DESIGNED };
const page = { pageType: "document", docBase: { look: "apricot" } };
const ctx = { pageContext: page, openDocument: openDocumentOf({ openDoc }) };

test("문서 초안이면 열린 글을 다듬기의 바탕으로 넘긴다", () => {
  expect(withOpenDocument("document-draft", ctx).pageContext).toEqual({
    pageType: "document", writeMode: "refine", docBase: null, currentTitle: "별 보는 밤", currentContent: DESIGNED,
  });
  expect(ctx.pageContext).toBe(page);
});

test("다른 스킬이거나 열린 글이 비어 있으면 그대로 둔다", () => {
  expect(withOpenDocument("sheet-draft", ctx)).toBe(ctx);
  const empty = { pageContext: page, openDocument: openDocumentOf({ openDoc: { title: "새 글", content: " \n" } }) };
  expect(empty.openDocument).toBeNull();
  expect(withOpenDocument("document-draft", empty)).toBe(empty);
});

test("스타일을 바꿀 수 있는 글이 열린 턴에만 스킬을 알려 준다", () => {
  expect(restyleNote(ctx)).toContain("document-draft");
  expect(restyleNote({ ...ctx, docDesign: readOpenDesign({ openDoc }).design })).toContain("document-draft");
  expect(restyleNote({ openDocument: { title: "", content: "![사진](a.png)" } })).toBe("");
  expect(restyleNote({ openDocument: null })).toBe("");
});
