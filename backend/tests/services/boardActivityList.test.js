/**
 * 보드 활동 탭 목록 규칙(#1701): 활동 탭과 Alter 검색이 같은 함수를 쓴다.
 */
import { isBoardAppForm, isOnBoardActivityList } from "../../src/services/boardActivityList.js";

const oid = (id) => ({ equals: (other) => String(other) === id, toString: () => id });
const admin = { _id: oid("admin-oid"), userId: "adm1", userName: "관리", auth: "member" };
const muse = { _id: oid("muse-oid"), userId: "muse", userName: "뮤즈", auth: "member" };
const board = {
  creator: oid("creator-oid"),
  schoolId: "school1",
  members: { groups: { manager: false, teacher: false, student: false }, users: [] },
  altBoardRole: { "admin-oid": "admin", "muse-oid": "admin" },
};
const form = (extra = {}) => ({ _id: "f1", isActive: true, board: "b1", creator: oid("muse-oid"), ...extra });

describe("보드 활동 탭 목록 규칙(#1701)", () => {
  test("남의 비공개 초안은 보드 관리자에게도 목록에 없고, 만든 사람에게는 있다", () => {
    expect(isOnBoardActivityList(form({ isDraft: true }), board, admin)).toBe(false);
    expect(isOnBoardActivityList(form({ isDraft: true }), board, muse)).toBe(true);
  });

  test("지운 활동은 없고, 공개 활동은 구성원에게 있다", () => {
    expect(isOnBoardActivityList(form({ isActive: false }), board, muse)).toBe(false);
    expect(isOnBoardActivityList(form(), board, admin)).toBe(true);
  });

  test("웹앱 활동은 활동 탭이 따로 거른다", () => {
    expect(isBoardAppForm(form({ kind: "app" }))).toBe(true);
    expect(isBoardAppForm(form())).toBe(false);
  });
});
