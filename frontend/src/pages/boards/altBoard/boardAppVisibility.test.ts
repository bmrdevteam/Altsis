import {
  isBoardAppActivity,
  withoutBoardAppActivities,
} from "./boardAppVisibility";

describe("boardAppVisibility", () => {
  test("앱 활동만 보드에서 숨긴다", () => {
    expect(isBoardAppActivity({ kind: "app" })).toBe(true);
    expect(isBoardAppActivity({ kind: "form" })).toBe(false);
    expect(isBoardAppActivity({})).toBe(false);
  });

  test("활동 목록에서 앱을 빼고 나머지 순서는 유지한다", () => {
    const forms = [
      { _id: "form", kind: "form" },
      { _id: "app", kind: "app" },
      { _id: "plain" },
    ];

    expect(withoutBoardAppActivities(forms).map((form) => form._id)).toEqual([
      "form",
      "plain",
    ]);
  });
});
