import {
  BOARD_TAB,
  boardTabNameAt,
  boardTabOf,
  boardTabOfHash,
  boardTabPath,
  courseBoardTabName,
  isBoardPath,
  isLegacyActivityHash,
} from "./boardTabs";

describe("보드 탭 키", () => {
  test("새 키와 옛 이름을 둘 다 같은 탭으로 읽는다", () => {
    expect(boardTabOf("activities")).toBe(BOARD_TAB.activities);
    expect(boardTabOf("활동")).toBe(BOARD_TAB.activities);
    expect(boardTabOf("문서")).toBe(BOARD_TAB.docs);
    expect(boardTabOf("채팅")).toBe(BOARD_TAB.chat);
    expect(boardTabOf("자료")).toBe(BOARD_TAB.materials);
  });

  test("보드 탭이 아닌 이름은 null", () => {
    expect(boardTabOf("기록")).toBeNull();
    expect(boardTabOf("계획서")).toBeNull();
    expect(boardTabOf("")).toBeNull();
    expect(boardTabOf(undefined)).toBeNull();
  });

  test("주소의 해시를 읽는다(인코딩된 옛 링크 포함)", () => {
    expect(boardTabOfHash("#chat")).toBe("chat");
    expect(boardTabOfHash("#채팅")).toBe("chat");
    expect(boardTabOfHash(`#${encodeURIComponent("문서")}`)).toBe("docs");
    expect(boardTabOfHash("")).toBeNull();
    expect(boardTabOfHash("#%E0%A4%A")).toBeNull();
  });

  test("보드 화면도 수업 화면도 탭 키를 쓴다", () => {
    expect(isBoardPath("/acad/school/boards/b1")).toBe(true);
    expect(isBoardPath("/acad/school/courses/mentoring/s1")).toBe(false);
    expect(boardTabNameAt("/acad/school/boards/b1", "chat")).toBe("chat");
    expect(boardTabNameAt("/acad/school/courses/enrolled/e1", "chat")).toBe("chat");
  });

  test("보드 탭 주소를 만든다", () => {
    expect(boardTabPath("b1", "docs")).toBe("/boards/b1#docs");
    expect(boardTabPath("b1", "activities", "?form=f1&mode=edit")).toBe(
      "/boards/b1?form=f1&mode=edit#activities"
    );
  });

  test("없어진 탭의 옛 해시는 활동 탭으로 넘길 대상이다", () => {
    expect(isLegacyActivityHash("양식")).toBe(true);
    expect(isLegacyActivityHash("기록")).toBe(true);
    expect(isLegacyActivityHash("활동")).toBe(false);
  });

  test("수업 화면에서도 탭 키로 탭을 가리키고, 옛 이름은 계속 같은 탭으로 읽힌다", () => {
    expect(courseBoardTabName("activities")).toBe("activities");
    expect(courseBoardTabName("chat")).toBe("chat");
    expect(boardTabOf("활동")).toBe(courseBoardTabName("activities"));
    expect(boardTabOf("채팅")).toBe(courseBoardTabName("chat"));
  });
});
