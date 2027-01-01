import { TBoard } from "types/board";
import { boardMembersText, boardWritersText } from "./boardPeople";

const none = { manager: false, teacher: false, student: false };
const person = (user: string) => ({ user, userId: user, userName: user });
const boardOf = (extra: object) => ({ _id: "b", ...extra }) as unknown as TBoard;

test("역할로 연 보드는 역할 이름을, 따로 넣은 사람은 수를 적는다", () => {
  const members = { groups: { ...none, teacher: true, student: true }, users: [person("a")] };
  expect(boardMembersText(boardOf({ members }))).toBe("교사, 학생, 1명");
  // 보드 안 역할을 받은 사람은 멤버와 겹치면 한 번만 센다
  expect(boardMembersText(boardOf({ members, altBoardRole: { a: "admin", b: "editor" } }))).toBe("교사, 학생, 2명");
  expect(boardMembersText(boardOf({ members: { groups: none, users: [] } }))).toBe("-");
  expect(boardMembersText(boardOf({ isDefault: true }))).toBe("전체");
});

test("작성 권한도 같은 꼴로 적는다", () => {
  expect(boardWritersText(boardOf({ writers: { groups: { ...none, manager: true, parent: true }, users: [] } }))).toBe("관리자, 학부모");
  expect(boardWritersText(boardOf({ writers: { groups: none, users: [] } }))).toBe("-");
  expect(boardWritersText(boardOf({ permissionWrite: { ...none, teacher: true, exceptions: [] } }))).toBe("교사");
});
