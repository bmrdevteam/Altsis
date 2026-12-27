/** 스타일 입힌 문서 초안: 그리기와, 이어서 다듬을 때 보낼 내용. */
import { LOOK_IDS } from "components/samples/looks";
import type { ChatMessage } from "./chatMessage";
import { documentMarkdown, styledBase } from "./styledDocument";
import type { TAlterDocumentDraftResult } from "./types";

/** 서버가 칸마다 보내는 모양 그대로(backend/tests/services/styledDocument.test.js) */
const DRAFT: TAlterDocumentDraftResult = {
  kind: "document", title: "총회 안내", look: "dancheong",
  content: "교무부\n\n**안녕하십니까.**\n\n- **장소**: 강당",
  doc: {
    kicker: "가정통신문", title: "총회 안내", meta: ["교무부"],
    blocks: [
      { kind: "text", text: "**안녕하십니까.**" },
      { kind: "heading", text: "안내" },
      { kind: "facts", rows: [["장소", "강당"], ["일시", ""]] },
      { kind: "table", head: ["시간", "내용"], rows: [["14:00", "인사"], ["15:00", ""]], widths: [0, 0] },
      { kind: "list", items: ["하나"] },
      { kind: "note", title: "꼭", lines: ["확인"] },
      { kind: "cards", items: [{ title: "가", text: "" }] },
      { kind: "slip", lead: "", ask: "", title: "회신서", rows: [["학생", "(      )학년"]] },
      { kind: "sign", date: "2026년 3월 2일", from: "○○학교장" },
    ],
  },
};
const said = (draft: TAlterDocumentDraftResult) => [{ id: "m1", role: "assistant", content: "", draft }] as ChatMessage[];

test.each(LOOK_IDS)("서버가 보내는 모든 칸을 %s(으)로 그린다", (look) => {
  const drawn = documentMarkdown({ ...DRAFT, look });
  ["총회 안내", "가정통신문", "강당", "14:00", "하나", "확인", "회신서", "○○학교장"].forEach((word) => expect(drawn).toContain(word));
  expect(drawn).not.toMatch(/undefined|NaN/);
});

test("스타일이 없거나 모르는 스타일이면 받은 글 그대로다", () => {
  expect(documentMarkdown({ kind: "document", title: "글", content: "본문" })).toBe("본문");
  expect(documentMarkdown({ ...DRAFT, look: "toString" as never })).toBe(DRAFT.content);
});

test("열린 문서의 디자인을 입힌 글이 있으면 그 글을 넣는다", () => {
  expect(documentMarkdown({ kind: "document", title: "글", content: "본문", dressed: "<p>본문</p>" })).toBe("<p>본문</p>");
});

test("넣은 그대로면 내용을 함께 보내고, 선생님이 고쳤으면 고친 글을 쓴다", () => {
  const content = documentMarkdown(DRAFT);
  const base = { docBase: { look: "dancheong", doc: DRAFT.doc }, currentContent: DRAFT.content };
  expect(styledBase(said(DRAFT), { title: "", content })).toEqual(base);
  expect(styledBase(said(DRAFT), { title: "", content: DRAFT.content })).toEqual(base);
  expect(styledBase(said(DRAFT), { title: "", content: content.replace("강당", "운동장") })).toBeNull();
  expect(styledBase(said(DRAFT), { title: "", content: "" })).toBeNull();
});
