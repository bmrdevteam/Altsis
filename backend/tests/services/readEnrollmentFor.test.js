/**
 * 수강 하나 조회: 내용은 본인만 읽고, 담당 교사와 학교 관리자는 어느 수업인지만 받는다(화면이 담당 화면으로 보낸다).
 */
import { Enrollment, Registration, Season, Syllabus } from "../../src/models/index.js";
import { readEnrollmentFor } from "../../src/services/enrollmentQueries.js";

jest.mock("../../src/models/index.js", () => ({
  Enrollment: jest.fn(),
  Registration: jest.fn(),
  Season: jest.fn(),
  Syllabus: jest.fn(),
}));

const person = (_id, extra = {}) => ({ _id, academyId: "alpha", auth: "member", schools: [], ...extra });
const item = (label, student) => ({ label, auth: { view: { student } } });
let enrollment;

beforeEach(() => {
  enrollment = { _id: "e1", syllabus: "c1", season: "t1", student: "stu", memo: "내 메모", evaluation: { 과제: "A", 관찰: "비공개" } };
  Enrollment.mockReturnValue({ findById: async (id) => (id === "e1" ? enrollment : null) });
  Syllabus.mockReturnValue({
    findById: () => ({ select: () => ({ lean: async () => ({ school: "s1", teachers: [{ _id: "tea" }] }) }) }),
  });
  Registration.mockReturnValue({
    // 등록에 복사해 둔 평가 항목이 비어 있어도(학기 양식과 맞추기 전) 점수가 빈칸으로 보이지 않는다
    findOne: async ({ user }) => (user === "stu" ? { formEvaluation: [] } : null),
  });
  Season.mockReturnValue({
    findById: () => ({ select: () => ({ lean: async () => ({ _id: "t1", formEvaluation: [item("과제", true), item("관찰", false)] }) }) }),
  });
});

test("본인은 학생에게 열린 평가 항목만 읽는다", async () => {
  const { status, body } = await readEnrollmentFor(person("stu"), "e1");
  expect(status).toBe(200);
  expect(body.enrollment.memo).toBe("내 메모");
  expect(body.enrollment.evaluation).toEqual({ 과제: "A" });
});

test.each([
  ["담당 교사", person("tea")],
  ["학교 관리자", person("mgr", { schools: [{ school: "s1", schoolAuth: "manager" }] })],
  ["아카데미 관리자", person("adm", { auth: "admin" })],
])("%s는 어느 수업인지만 받는다", async (_name, user) => {
  expect(await readEnrollmentFor(user, "e1")).toEqual({
    status: 200,
    body: { enrollment: { _id: "e1", syllabus: "c1" } },
  });
});

test.each([
  ["다른 학생", person("other")],
  ["다른 학교 관리자", person("mgr2", { schools: [{ school: "s2", schoolAuth: "manager" }] })],
])("%s에게는 열리지 않는다", async (_name, user) => {
  expect(await readEnrollmentFor(user, "e1")).toEqual({ status: 403, body: { message: "PERMISSION_DENIED" } });
});

test("없는 수강은 404", async () => {
  expect((await readEnrollmentFor(person("stu"), "nope")).status).toBe(404);
});
