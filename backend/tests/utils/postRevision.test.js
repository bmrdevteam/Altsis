import {
  POST_CONFLICT,
  changesPostText,
  currentRevision,
  findPostConflict,
} from "../../src/utils/postRevision.js";

describe("게시글 동시 수정 감지", () => {
  const post = { revision: 3, title: "제목", content: "본문", updatedAt: "2026-12-18T00:00:00Z", lastEditorName: "홍길동" };

  test("revision이 없던 예전 글은 0으로 본다", () => {
    expect(currentRevision({})).toBe(0);
    expect(currentRevision({ revision: 2 })).toBe(2);
  });

  test("baseRevision을 보내지 않으면 예전처럼 저장한다", () => {
    expect(findPostConflict(post, { content: "새 본문" })).toBeNull();
  });

  test("같은 revision에서 고친 저장은 통과한다", () => {
    expect(findPostConflict(post, { baseRevision: 3, content: "새 본문" })).toBeNull();
  });

  test("그사이 다른 저장이 있었으면 충돌로 알린다", () => {
    expect(findPostConflict(post, { baseRevision: 2, content: "새 본문" })).toEqual({
      message: POST_CONFLICT,
      revision: 3,
      updatedAt: "2026-12-18T00:00:00Z",
      lastEditorName: "홍길동",
    });
  });

  test("덮어쓰기를 고르면 저장한다", () => {
    expect(findPostConflict(post, { baseRevision: 2, force: true })).toBeNull();
  });

  test("제목·본문이 바뀔 때만 revision을 올린다", () => {
    expect(changesPostText(post, { content: "본문" })).toBe(false);
    expect(changesPostText(post, { content: "새 본문" })).toBe(true);
    expect(changesPostText(post, { title: "새 제목" })).toBe(true);
    expect(changesPostText(post, { isDraft: true })).toBe(false);
  });
});
