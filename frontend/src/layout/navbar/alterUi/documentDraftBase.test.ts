import { documentDraftBase } from "./documentDraftBase";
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

test("넣은 초안이거나 초안이 없으면 편집기 글을 쓴다", () => {
  const msgs = [user("u1"), draft("a1", "첫 문단")];
  expect(documentDraftBase(msgs, new Set(["a1"]))).toBeNull();
  expect(documentDraftBase([user("u1")], new Set())).toBeNull();
});
