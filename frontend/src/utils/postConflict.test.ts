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

describe("양식 응답 저장 충돌", () => {
  const { isRowConflict, rowConflictMessage, ROW_CONFLICT } = require("./postConflict");
  test("409 ROW_CONFLICT만 충돌로 본다", () => {
    expect(
      isRowConflict({ response: { status: 409, data: { message: ROW_CONFLICT } } })
    ).toBe(true);
    expect(
      isRowConflict({ response: { status: 409, data: { message: "이미 응답하셨습니다." } } })
    ).toBe(false);
  });
  test("언제 저장됐는지 알려 준다", () => {
    expect(rowConflictMessage("2026-12-18T05:07:00")).toContain("12월 18일 05:07에");
    expect(rowConflictMessage(null)).toContain("다른 곳에서 먼저 저장됐어요");
  });
});
