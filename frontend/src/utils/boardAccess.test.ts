/** 보드에서 할 수 있는 일: 문서 쓰기와 활동 만들기 */
import { TBoard } from "types/board";
import { canViewAllRowsForm, getMyAltBoardRole } from "pages/boards/altBoard/formAccess";
import { canManageActivities, canManageBoard, canWriteBoard } from "./boardAccess";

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

describe("학부모 전용 계정은 담당·관리 권한을 갖지 않는다", () => {
  const parent = { ...user, isParent: true };
  const made = board({ creator: "u1", altBoardRole: { u1: "admin" }, members: { groups: {}, users: [] } });
  const admin = board({ altBoardRole: { u1: "admin" }, members: { groups: {}, users: [] } });
  const writer = board({ altBoardRole: { u1: "writer" }, members: { groups: {}, users: [] } });

  test("보드 관리와 활동 만들기: 만든 사람·관리자·작성자로 적혀 있어도 아니다", () => {
    for (const one of [made, admin]) {
      expect(canManageBoard(one, user)).toBe(true);
      expect(canManageBoard(one, parent)).toBe(false);
      expect(canWriteBoard(one, user)).toBe(true);
      expect(canWriteBoard(one, parent)).toBe(false);
    }
    for (const one of [made, admin, writer]) {
      expect(canManageActivities(one, user, "teacher")).toBe(true);
      expect(canManageActivities(one, parent, "parent")).toBe(false);
    }
    expect(canManageBoard(writer, user)).toBe(false);
    expect(canManageBoard(null, user)).toBe(false);
  });

  test("보드에서는 이름이 적혀 있거나 학부모에게 연 보드의 구성원이다", () => {
    expect(getMyAltBoardRole(made, parent, "parent")).toBeNull();
    expect(getMyAltBoardRole(writer, parent, "parent")).toBe("respondent");
    expect(getMyAltBoardRole({ ...made, members: { groups: { parent: true }, users: [] } } as any, parent, "parent")).toBe("respondent");
  });

  test("기록 전체 보기: 활동을 만들었거나 작성 권한 명단에 있어도 아니다", () => {
    const own = { _id: "f", creator: "u1" } as any;
    const chosen = { _id: "f", creator: "x", writers: { groups: {}, users: [{ user: "u1", userId: "jiwoo" }] } } as any;
    for (const form of [own, chosen]) {
      expect(canViewAllRowsForm(form, writer, user, "respondent", "teacher")).toBe(true);
      expect(canViewAllRowsForm(form, writer, parent, "respondent", "parent")).toBe(false);
    }
  });
});
