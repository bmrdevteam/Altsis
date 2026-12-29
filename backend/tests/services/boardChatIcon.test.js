import { boardChatLook, normalizeBoardChatIcon } from "../../src/services/boardChatIcon.js";

describe("boardChatIcon", () => {
  it("목록에 있는 아이콘만 받는다", () => {
    expect(normalizeBoardChatIcon("forum")).toBe("forum");
    expect(normalizeBoardChatIcon("")).toBeUndefined();
    expect(normalizeBoardChatIcon("<script>")).toBeUndefined();
    expect(normalizeBoardChatIcon(3)).toBeUndefined();
  });

  it("보드의 표지 색·이미지·아이콘을 목록용으로 꺼낸다", () => {
    expect(
      boardChatLook({ coverColor: "#ef4444", coverImage: "", chatIcon: "school" })
    ).toEqual({ boardCoverColor: "#ef4444", boardCoverImage: undefined, boardChatIcon: "school" });
    expect(boardChatLook(undefined)).toEqual({
      boardCoverColor: undefined,
      boardCoverImage: undefined,
      boardChatIcon: undefined,
    });
  });
});
