import { accountFromGrade, parseParentCell } from "./parentAccount";

describe("계정 만들 때의 학부모 표시", () => {
  test("등급 「학부모」는 멤버 등급 + 학부모 전용으로 보낸다", () => {
    expect(accountFromGrade("parent")).toEqual({
      auth: "member",
      isParent: true,
    });
    expect(accountFromGrade("member")).toEqual({
      auth: "member",
      isParent: false,
    });
    expect(accountFromGrade("manager")).toEqual({
      auth: "manager",
      isParent: false,
    });
    expect(accountFromGrade("admin")).toEqual({
      auth: "admin",
      isParent: false,
    });
  });

  test.each(["Y", "y", " 예 ", "O", "true", 1, "학부모"])(
    "엑셀 칸 %p → 학부모",
    (value) => {
      expect(parseParentCell(value)).toBe(true);
    },
  );

  test.each(["", undefined, null, "N", "아니오", "0", "x"])(
    "엑셀 칸 %p → 일반 계정",
    (value) => {
      expect(parseParentCell(value)).toBe(false);
    },
  );
});
