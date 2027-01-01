/** 보드에서 할 수 있는 일: 문서 쓰기와 활동 만들기 */
import { TBoard } from "types/board";
import { getMyAltBoardRole } from "pages/boards/altBoard/formAccess";
import { canManageActivities, canWriteBoard } from "./boardAccess";

const board = (extra: object = {}) => ({ _id: "b", school: "s1", creator: "someone", ...extra }) as unknown as TBoard;
const user = { _id: "u1", userId: "jiwoo", auth: "member", schools: [] } as any;
const manager = { ...user, auth: "admin" };

test("문서: 만든 사람, 작성자로 정한 사람, 관리자·작성자 역할, 학교 관리자가 쓴다", () => {
  expect(canWriteBoard(board(), user)).toBe(false);
  expect(canWriteBoard(board({ creator: "u1" }), user)).toBe(true);
  expect(canWriteBoard(board({ writers: { users: [{ userId: "jiwoo" }] } }), user)).toBe(true);
  expect(canWriteBoard(board({ altBoardRole: { u1: "writer" } }), user)).toBe(true);
  expect(canWriteBoard(board({ altBoardRole: { u1: "reader" } }), user)).toBe(false);
  expect(canWriteBoard(board(), manager)).toBe(true);
  expect(canWriteBoard(null, manager)).toBe(false);
  expect(canWriteBoard(board(), null)).toBe(false);
});

test("활동: 관리자·작성자 역할과 학교 관리자가 만든다", () => {
  expect(canManageActivities(board(), user)).toBe(false);
  expect(canManageActivities(board({ altBoardRole: { u1: "writer" } }), user)).toBe(true);
  expect(canManageActivities(board({ altBoardRole: { u1: "admin" } }), user)).toBe(true);
  expect(canManageActivities(board(), manager)).toBe(true);
});

test("활동: 학교 매니저는 그 학교의 보드에서만, 구성원이 아니어도 응답자로 치지 않고 관리한다", () => {
  const here = { ...user, schools: [{ school: "s1", schoolAuth: "manager" }] };
  const elsewhere = { ...user, schools: [{ school: "s2", schoolAuth: "manager" }, { school: "s1", schoolAuth: "member" }] };
  const closed = board({ members: { groups: { manager: false, teacher: true, student: false }, users: [] } });
  expect(canManageActivities(closed, here, "student")).toBe(true);
  expect(getMyAltBoardRole(closed, here, "student")).toBeNull();
  expect(canManageActivities(closed, elsewhere, "student")).toBe(false);
});
