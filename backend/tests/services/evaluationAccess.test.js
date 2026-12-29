import { jest } from "@jest/globals";
import { evaluationAuthOf } from "../../src/utils/evaluationForm.js";

const mockRegistrationFindOne = jest.fn();
const mockRegistrationExists = jest.fn();
let mockSeasonForm = [];
jest.mock("../../src/models/index.js", () => ({
  Registration: () => ({ findOne: mockRegistrationFindOne, exists: mockRegistrationExists }),
  Season: () => ({
    findById: () => ({ select: () => ({ lean: async () => ({ formEvaluation: mockSeasonForm }) }) }),
  }),
}));

const { canViewEvaluationItem, editableEvaluationItems } = require("../../src/services/evaluationAccess.js");

const item = (label, authOption, type = "file") => ({ label, type, authOption, auth: evaluationAuthOf(authOption) });
const form = [
  item("교사 자료", "editByTeacher"),
  item("결과물", "editByTeacherAndStudentCanView"),
  item("내 사진", "editByStudent"),
];
const enrollment = { school: "s1", season: "t1", student: "stu", teachers: [{ _id: "tea" }] };
const user = (_id, extra = {}) => ({ _id, academyId: "dalbit", auth: "member", schools: [], ...extra });
const labels = (result) => result.items?.map((one) => one.label);

beforeEach(() => {
  mockSeasonForm = form;
  mockRegistrationFindOne.mockReset().mockResolvedValue({ permissionEvaluationV2: true, formEvaluation: form });
  mockRegistrationExists.mockReset().mockResolvedValue(null);
});

describe("editableEvaluationItems", () => {
  test("담당 교사는 교사 항목만, 학생은 학생 항목만 쓴다", async () => {
    expect(labels(await editableEvaluationItems(user("tea"), enrollment))).toEqual(["교사 자료", "결과물"]);
    expect(labels(await editableEvaluationItems(user("stu"), enrollment))).toEqual(["내 사진"]);
  });

  test("다른 교사와 다른 학생은 못 쓴다", async () => {
    expect(await editableEvaluationItems(user("other"), enrollment)).toMatchObject({ status: 403 });
  });

  test("평가 기간이 닫히면 담당 교사도 못 쓴다", async () => {
    mockRegistrationFindOne.mockResolvedValue({ permissionEvaluationV2: false, formEvaluation: form });
    expect(await editableEvaluationItems(user("tea"), enrollment)).toMatchObject({ status: 403 });
  });

  test("등록에 양식이 없으면 학기 양식을 쓴다", async () => {
    mockRegistrationFindOne.mockResolvedValue({ permissionEvaluationV2: true, formEvaluation: [] });
    expect(labels(await editableEvaluationItems(user("tea"), enrollment))).toEqual(["교사 자료", "결과물"]);
  });
});

describe("canViewEvaluationItem", () => {
  const seen = async (who) => {
    const out = [];
    for (const { label } of form) if (await canViewEvaluationItem(who, enrollment, label)) out.push(label);
    return out;
  };

  test("담당 교사는 모두 본다", async () => {
    expect(await seen(user("tea"))).toHaveLength(3);
  });

  test("학생은 학생에게 열린 항목만 본다", async () => {
    expect(await seen(user("stu"))).toEqual(["결과물", "내 사진"]);
  });

  test("학부모는 학생과 같고, 남은 아무것도 못 본다", async () => {
    mockRegistrationExists.mockImplementation(async (query) => (query["parents.user"] === "mom" ? { _id: "r" } : null));
    expect(await seen(user("mom"))).toEqual(["결과물", "내 사진"]);
    expect(await seen(user("other"))).toEqual([]);
  });
});
