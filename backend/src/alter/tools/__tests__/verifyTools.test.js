/**
 * 쓰기 도구의 저장 뒤 다시 읽기(#879). 저장소 읽기는 가짜로 바꾸고, 도구가 결과를 어떻게 판정하는지 본다.
 * 실제 저장소로 확인하는 것은 writeCommitDb.test.js.
 */
const mockRead = { post: null, comment: null, message: null };
jest.mock("../lib/savedRead.js", () => ({
  readPost: async () => mockRead.post,
  readComment: async () => mockRead.comment,
  readChatMessage: async () => mockRead.message,
  readCalendarEvent: async () => null,
  readReminder: async () => null,
  readMemory: async () => null,
  verifySavedPost: async () => null,
  verifySavedForm: async () => null,
  isLive: (doc) => !!doc && doc.isActive !== false,
  sameInstant: () => true,
}));

import { getTool } from "../registry.js";

const ctx = { academyId: "acad", user: { _id: "u1" } };

describe("보드 글 다시 읽기", () => {
  const { verifySavedPost } = jest.requireActual("../lib/savedRead.js");
  const verify = (done) => verifySavedPost("acad", done, async () => mockRead.post);

  it("글 쓰기 도구는 저장소 다시 읽기로 이어진다", () => {
    expect(typeof getTool("write_post").verify).toBe("function");
  });

  it("만든 글은 제목과 공개 상태를 본다", async () => {
    const done = { saved: { kind: "post", id: "p1" }, expect: { title: "공지", isDraft: true } };
    mockRead.post = { title: "공지", isDraft: true };
    expect(await verify(done)).toEqual({ ok: true });
    mockRead.post = { title: "공지", isDraft: false };
    expect((await verify(done)).ok).toBe(false);
    mockRead.post = { title: "공지", isDraft: true, isActive: false };
    expect((await verify(done)).ok).toBe(false);
  });

  it("옮긴 글은 보드를 본다", async () => {
    const done = { saved: { kind: "post", id: "p1" }, expect: { board: "b2" } };
    mockRead.post = { title: "공지", board: "b2" };
    expect(await verify(done)).toEqual({ ok: true });
    mockRead.post = { title: "공지", board: "b1" };
    expect((await verify(done)).ok).toBe(false);
  });

  it("지운 글은 더 보이지 않아야 하고, 고정은 상태를 본다", async () => {
    const manage = getTool("manage_post");
    mockRead.post = { title: "공지", isActive: false };
    expect(await manage.verify(ctx, {}, { expect: { id: "p1", gone: true } })).toEqual({ ok: true });
    mockRead.post = { title: "공지" };
    expect((await manage.verify(ctx, {}, { expect: { id: "p1", gone: true } })).ok).toBe(false);
    mockRead.post = { title: "공지", isPinned: true };
    expect(await manage.verify(ctx, {}, { expect: { id: "p1", isPinned: true } })).toEqual({ ok: true });
    expect((await manage.verify(ctx, {}, { expect: { id: "p1", isPinned: false } })).ok).toBe(false);
  });
});

describe("댓글·메시지 다시 읽기", () => {
  it("댓글은 내용이 저장한 대로인지, 지운 댓글은 사라졌는지 본다", async () => {
    const tool = getTool("comment_post");
    mockRead.comment = { content: "확인했습니다" };
    expect(await tool.verify(ctx, {}, { expect: { id: "c1", content: "확인했습니다" } })).toEqual({ ok: true });
    expect((await tool.verify(ctx, {}, { expect: { id: "c1", content: "다른 말" } })).ok).toBe(false);
    expect((await tool.verify(ctx, {}, { expect: { id: "c1", gone: true } })).ok).toBe(false);
    mockRead.comment = { content: "확인했습니다", isActive: false };
    expect(await tool.verify(ctx, {}, { expect: { id: "c1", gone: true } })).toEqual({ ok: true });
    // 컨트롤러가 id를 돌려주지 않으면 읽을 대상이 없어 판정하지 않는다.
    expect(await tool.verify(ctx, {}, {})).toBeNull();
  });

  it("1:1 메시지는 보낸 메시지가 모두 남았는지 본다", async () => {
    const tool = getTool("send_direct_message");
    mockRead.message = { content: "안녕하세요" };
    expect(await tool.verify(ctx, {}, { expect: { messageIds: ["m1", "m2"] } })).toEqual({ ok: true });
    mockRead.message = { content: "안녕하세요", isDeleted: true };
    expect((await tool.verify(ctx, {}, { expect: { messageIds: ["m1"] } })).ok).toBe(false);
    mockRead.message = null;
    expect((await tool.verify(ctx, {}, { expect: { messageIds: ["m1"] } })).ok).toBe(false);
  });
});

describe("활동 다시 읽기", () => {
  const { verifySavedForm } = jest.requireActual("../lib/savedRead.js");
  const form = { title: "단원 퀴즈", fields: [{}, {}], settings: { quizMode: true } };
  const verify = (expect, saved = form) => verifySavedForm("acad", expect, async () => saved);

  it("제목·문항 수·채점 방식을 저장한 대로인지 본다", async () => {
    expect(await verify({ id: "f1", title: "단원 퀴즈", fieldCount: 2, mode: "quiz" })).toEqual({ ok: true });
    expect((await verify({ id: "f1", title: "다른 이름" })).ok).toBe(false);
    expect((await verify({ id: "f1", fieldCount: 3 })).ok).toBe(false);
    expect((await verify({ id: "f1", mode: "assessment" })).ok).toBe(false);
    expect((await verify({ id: "f1" }, { ...form, isActive: false })).ok).toBe(false);
    expect((await verify({ id: "f1" }, null)).ok).toBe(false);
    expect(await verify(undefined)).toBeNull();
  });

  it("활동 도구 넷이 모두 다시 읽기를 갖췄다", () => {
    for (const name of ["create_activity", "edit_activity", "copy_activity", "set_grading"]) {
      expect(typeof getTool(name).verify).toBe("function");
    }
  });
});
