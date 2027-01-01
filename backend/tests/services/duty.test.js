/** 학부모 전용 계정은 담당·관리 권한을 갖지 않는다. 교사·학생·관리자의 권한은 맡은 자리 그대로다. */
import { canManageAttendance } from "../../src/services/attendanceRules.js";
import { loadAppContext } from "../../src/services/altAppAccess.js";
import { canManageForm, canModifyForm, canViewAllRows, isFormMember, isFormRespondent } from "../../src/services/altForms.js";
import { boardAccess } from "../../src/services/boardAccess.js";
import { isOnBoardActivityList } from "../../src/services/boardActivityList.js";
import { canManageBoard, getBoardMembers, isBoardWriter, resolveAltBoardRole } from "../../src/services/boards.js";
import { boardRoleFor, isCourseTeacher, isMaker } from "../../src/services/duty.js";
import { isCourseStaff } from "../../src/services/enrollmentAccess.js";
import { canViewEvaluationItem, editableEvaluationItems } from "../../src/services/evaluationAccess.js";
import { getCourseTodosForUser } from "../../src/services/schoolCourseTodos.js";
import { canViewSurveyResults } from "../../src/services/surveyFileAccess.js";
import { canManageBoardChatRooms } from "../../src/utils/boardChatPermissions.js";
import { canBypassSeasonRegistration } from "../../src/utils/boardSeasonScope.js";

const mockDb = { users: [], registrations: [], board: null, form: null };
jest.mock("../../src/models/index.js", () => {
  const rows = (value) => ({ select() { return this; }, sort() { return this; }, lean: async () => value, then: (done, fail) => Promise.resolve(value).then(done, fail) });
  const matches = (row, query) => ["user", "season", "role"].every((key) => query[key] === undefined || (query[key].$in ? query[key].$in.map(String).includes(row[key]) : row[key] === query[key]));
  return {
    User: () => ({ find: (query) => rows(mockDb.users.filter((user) => !query.$or && !query.auth && (!query._id || query._id.$in.map(String).includes(user._id)))) }),
    Registration: () => ({
      find: (query) => rows(mockDb.registrations.filter((row) => matches(row, query))),
      findOne: (query) => rows(mockDb.registrations.find((row) => matches(row, query)) || null),
      exists: async (query) => mockDb.registrations.find((row) => matches(row, query)) || null,
    }),
    Season: () => ({ findById: () => rows({ formEvaluation: [] }) }),
    Board: () => ({ findOne: () => rows(mockDb.board), findById: () => rows(mockDb.board) }),
    SurveyResponse: () => ({ findOne: async () => null }),
  };
});
jest.mock("../../src/models/AltForm.js", () => ({ AltForm: () => ({ findOne: async () => mockDb.form }) }));
jest.mock("../../src/models/AltApp.js", () => ({ AltApp: () => ({ findOne: async () => ({ _id: "app" }) }) }));
jest.mock("../../src/models/AltAppRecord.js", () => ({ AltAppRecord: () => ({}) }));
jest.mock("../../src/models/Board.js", () => ({ Board: () => ({ findById: async () => mockDb.board }) }));
jest.mock("../../src/services/academyTimeZone.js", () => ({ loadSchoolTimeZone: async () => "Asia/Seoul" }));

const account = (_id, more = {}) => ({ _id, userId: `${_id}-login`, userName: _id, academyId: "a", auth: "member", schools: [{ school: "s", schoolId: "s", schoolAuth: "member" }], ...more });
const register = (user, role) => {
  mockDb.users.push(user);
  if (role) mockDb.registrations.push({ user: user._id, userId: user.userId, season: "t", role, permissionEvaluationV2: true, formEvaluation: [{ label: "점수", authOption: "editByTeacher" }] });
  return user;
};
const listed = (user) => ({ user: user._id, userId: user.userId, userName: user.userName });

// 같은 자리에 있는 두 사람. 한 사람은 그 뒤 학기 등록이 모두 학부모로 바뀌었다.
const teacher = register(account("tea"), "teacher");
const student = register(account("stu2"), "student");
// 교사이면서 학부모인 사람은 학부모 전용 계정이 아니라 표시가 없다
const teacherParent = register(account("teaMom"), "parent");
mockDb.registrations.push({ ...mockDb.registrations.at(-1), season: "t2", role: "teacher" });
const parent = register(account("mom", { isParent: true }), "parent");
// 학부모이면서 관리자인 사람은 학부모 전용 계정이 아니다
const managerParent = register(account("boss", { isParent: true, schools: [{ school: "s", schoolId: "s", schoolAuth: "manager" }] }), "parent");

const course = (holder) => ({ _id: "c", school: "s", season: "t", user: holder._id, teachers: [{ _id: holder._id, userId: holder.userId }], student: "stu" });
const made = (holder) => ({ _id: "b", school: "s", schoolId: "s", creator: holder._id, members: { groups: {}, users: [] }, writers: { groups: {}, users: [] }, altBoardRole: new Map([[holder._id, "admin"]]) });
const named = (holder, role) => ({ ...made({ _id: "someone" }), members: { groups: {}, users: [listed(holder)] }, altBoardRole: new Map([[holder._id, role]]) });
const activity = (holder, more) => ({ _id: "f", creator: holder._id, ...more });

/** 맡은 자리로 생기는 권한 하나씩 */
const RIGHTS = {
  "만든 사람": (me) => isMaker(me, me._id),
  "담당 교사": (me) => isCourseTeacher(me, course(me)),
  "수강 명부와 평가": (me) => isCourseStaff(me, course(me)),
  출석부: (me) => canManageAttendance(me, course(me)),
  "평가 쓰기": async (me) => Boolean((await editableEvaluationItems(me, course(me))).items),
  "평가 보기": (me) => canViewEvaluationItem(me, course(me), "점수"),
  "만든 보드의 관리": (me) => canManageBoard(made(me), me),
  "보드 관리자로 적힌 보드의 관리": (me) => canManageBoard(named(me, "admin"), me),
  "만든 보드 열기": async (me) => (await boardAccess("a", made(me), me)).canRead,
  "만든 보드에 글쓰기": (me) => isBoardWriter(made(me), me, null),
  "학기 등록 없이 학기 보드 열기": (me) => canBypassSeasonRegistration(made(me), me),
  "채팅 방 관리": (me) => canManageBoardChatRooms(made(me), me),
  "작성자로 적힌 보드의 채팅 방 관리": (me) => canManageBoardChatRooms(named(me, "writer"), me),
  "활동 만들기": (me) => canManageForm(named(me, "writer"), me),
  "만든 활동 고치기": (me) => canModifyForm(activity(me), named(me, "respondent"), me),
  "만든 비공개 활동": (me) => isOnBoardActivityList(activity(me, { isDraft: true }), named(me, "respondent"), me),
  "만든 활동의 모든 응답": (me) => canViewAllRows(activity(me), named(me, "respondent"), me),
  "작성 권한 명단에 든 활동의 모든 응답": (me) => canViewAllRows({ _id: "f", creator: "someone", writers: { groups: {}, users: [listed(me)] } }, named(me, "respondent"), me),
  "만든 웹앱의 관리": async (me) => {
    Object.assign(mockDb, { board: named(me, "respondent"), form: activity(me, { kind: "app" }) });
    return (await loadAppContext("a", "f", me)).isStaff;
  },
  "쓴 글에 단 설문의 결과": (me) => {
    mockDb.board = { ...named(me, "respondent"), isActive: true };
    return canViewSurveyResults(me, { board: "b", author: me._id }, { settings: {} });
  },
};

describe.each(Object.entries(RIGHTS))("%s", (_name, right) => {
  test("교사·학생·교사인 학부모·관리자는 그대로이고 학부모 전용 계정에는 없다", async () => {
    for (const person of [teacher, student, teacherParent, managerParent]) expect(await right(person)).toBe(true);
    expect(await right(parent)).toBe(false);
  });
});

test("학교 관리자는 학부모로 등록돼 있어도 관리한다", async () => {
  const board = made(teacher);
  expect(canManageBoard(board, managerParent)).toBe(true);
  expect(isCourseStaff(managerParent, course(teacher))).toBe(true);
  expect(canViewAllRows(activity(teacher), board, managerParent)).toBe(true);
});

test("보드에 이름이 적힌 학부모는 구성원으로 읽고 낸다", async () => {
  for (const role of ["admin", "writer", "respondent"]) {
    const board = named(parent, role);
    expect((await boardAccess("a", board, parent)).canRead).toBe(true);
    expect(resolveAltBoardRole(board, parent)).toBe("respondent");
    expect(isFormMember(activity(teacher), board, parent)).toBe(true);
    expect(isFormRespondent(activity(teacher), board, parent)).toBe(true);
  }
  expect(isBoardWriter({ ...named(parent, "writer"), writers: { groups: {}, users: [listed(parent)] } }, parent, "parent")).toBe(true);
});

test("관리자로만 적힌 학부모는 멤버 목록에도 없어, 목록과 열 수 있는 사람이 같다", async () => {
  const ids = async (board) => (await getBoardMembers("a", board)).map(({ user }) => user);
  expect(await ids(made(teacher))).toEqual(["tea"]);
  expect(await ids(made(parent))).toEqual([]);
  expect(await ids(named(parent, "admin"))).toEqual(["mom"]);
});

test("수업의 할 일은 등록도 읽지 않고 비어 있다", async () => {
  expect(await getCourseTodosForUser("a", { _id: "s" }, parent, "t")).toEqual({ items: [], count: 0 });
});

test("적힌 역할은 학부모 전용 계정에게만 달라진다", () => {
  expect(["admin", "writer", "respondent", undefined].map((role) => boardRoleFor(teacher, role))).toEqual(["admin", "writer", "respondent", undefined]);
  expect(["admin", "writer", "respondent", undefined].map((role) => boardRoleFor(parent, role))).toEqual([undefined, "respondent", "respondent", undefined]);
  expect(isMaker({}, undefined)).toBe(false);
  expect(isCourseTeacher({}, { teachers: [{}] })).toBe(false);
});
