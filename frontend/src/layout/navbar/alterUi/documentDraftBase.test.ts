import { documentDraftBase, lastSyllabusItems, pastesDocument } from "./documentDraftBase";
import type { ChatMessage } from "./chatMessage";

const draft = (id: string, content: string): ChatMessage => ({
  id,
  role: "assistant",
  content: "",
  draft: { kind: "document", title: "학교 텃밭 안내", content } as any,
});
const user = (id: string): ChatMessage => ({ id, role: "user", content: "둘째 문단만 바꿔 줘" });

test("넣지 않은 마지막 문서 초안을 고칠 글로 쓴다(#2551)", () => {
  const msgs = [user("u1"), draft("a1", "첫 문단\n\n둘째 문단"), user("u2")];
  expect(documentDraftBase(msgs, new Set())).toEqual({ id: "a1", title: "학교 텃밭 안내", content: "첫 문단\n\n둘째 문단" });
});

test("디자인을 입힌 초안이면 입힌 글을 고친다", () => {
  const dressed = { ...draft("a1", "첫 문단"), draft: { kind: "document", title: "안내", content: "첫 문단", dressed: "<p>첫 문단</p>" } as any };
  expect(documentDraftBase([user("u1"), dressed], new Set())?.content).toBe("<p>첫 문단</p>");
});

test("넣은 초안이거나 초안이 없으면 편집기 글을 쓴다", () => {
  const msgs = [user("u1"), draft("a1", "첫 문단")];
  expect(documentDraftBase(msgs, new Set(["a1"]))).toBeNull();
  expect(documentDraftBase([user("u1")], new Set())).toBeNull();
});

describe("이어 고칠 강의계획서와 붙여 넣은 글", () => {
  it("가장 최근 강의계획서 초안의 칸을 준다", () => {
    const draftOf = (value: string) => ({ kind: "syllabus" as const, items: [{ field: "1주차", value }] });
    const rows = [
      { id: "1", role: "assistant", content: "", draft: draftOf("앞") },
      { id: "2", role: "assistant", content: "", draft: draftOf("뒤") },
      { id: "3", role: "assistant", content: "네" },
    ] as unknown as Parameters<typeof lastSyllabusItems>[0];
    expect(lastSyllabusItems(rows)).toEqual([{ field: "1주차", value: "뒤" }]);
    expect(lastSyllabusItems([])).toEqual([]);
  });
  it("여러 줄로 붙인 글만 점검할 글로 본다", () => {
    expect(pastesDocument("이 문서 점검해 줘")).toBe(false);
    expect(pastesDocument(["점검해 줘", "가".repeat(30), "나".repeat(30), "다".repeat(30)].join("\n"))).toBe(true);
  });
});
