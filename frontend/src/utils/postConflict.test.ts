import {
  POST_CONFLICT,
  postConflictMessage,
  readPostConflict,
} from "./postConflict";

describe("게시글 저장 충돌", () => {
  test("409 POST_CONFLICT만 충돌로 읽는다", () => {
    const err = {
      response: {
        status: 409,
        data: { message: POST_CONFLICT, revision: 4, lastEditorName: "김선생" },
      },
    };
    expect(readPostConflict(err)).toEqual(err.response.data);
    expect(
      readPostConflict({ response: { status: 403, data: { message: POST_CONFLICT } } })
    ).toBeNull();
    expect(
      readPostConflict({ response: { status: 409, data: { message: "OTHER" } } })
    ).toBeNull();
    expect(readPostConflict(new Error("network"))).toBeNull();
  });

  test("누가 저장했는지 알려 준다", () => {
    expect(postConflictMessage({ lastEditorName: "김선생" })).toContain(
      "김선생 님이 먼저 저장했어요"
    );
    expect(postConflictMessage({})).toContain("다른 사람이 먼저 저장했어요");
    expect(
      postConflictMessage({ updatedAt: "2026-12-18T05:07:00" })
    ).toContain("12월 18일 05:07에");
  });
});
