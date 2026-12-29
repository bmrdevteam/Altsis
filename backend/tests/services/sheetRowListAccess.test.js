/**
 * 양식 응답을 읽는 경로의 공통 판정(services/sheetRowListAccess.js).
 * 목록·결재 목록·응답 수·중복 검사 조합이 모두 이 판정을 거친다.
 */
var mockState = {};

function mockModel(name) {
  return () => ({
    findById: (id) => {
      const found = (mockState[name] || []).find((doc) => String(doc._id) === String(id)) || null;
      return {
        lean: async () => found,
        then: (resolve, reject) => Promise.resolve(found).then(resolve, reject),
      };
    },
  });
}

jest.mock("../../src/models/index.js", () => ({
  AltForm: mockModel("AltForm"),
  Board: mockModel("Board"),
}));
// 보드 판정(학기 확인) 자체는 boardAccess 시험이 본다.
jest.mock("../../src/services/boardAccess.js", () => ({
  boardAccess: async () => ({ allowed: true, role: null, canRead: true, canWrite: false }),
}));
// 역할 판정 자체는 services/altForms.js 시험이 본다. 여기서는 사용자에 붙인 표시로 흉내 낸다.
jest.mock("../../src/services/altForms.js", () => ({
  getAltBoardRole: (board, user) => user.boardRole || null,
  canViewAllRows: (form, board, user) => user.viewAll === true,
  isFormMember: (form, board, user) => user.member === true,
  getFormViewerRole: (form, board, user) => (user.viewAll ? "staff" : null),
}));
jest.mock("../../src/utils/approvalLine.js", () => ({
  buildApprovalAccessOr: (form, userId) =>
    (form.approvers || []).includes(userId) ? [{ "_approval.approvers": userId }] : [],
}));

import { resolveSheetRowListAccess, scalarFieldFilters } from "../../src/services/sheetRowListAccess.js";

const FORM_ID = "64b000000000000000000001";
const BOARD_ID = "64b000000000000000000002";
const user = (extra = {}) => ({ _id: "u1", userId: "user1", academyId: "acad", ...extra });

beforeEach(() => {
  mockState = {
    AltForm: [{ _id: FORM_ID, board: BOARD_ID, isActive: true, settings: {}, approvers: ["approver"] }],
    Board: [{ _id: BOARD_ID, schoolId: "school1" }],
  };
});

describe("resolveSheetRowListAccess", () => {
  it("form이 없으면 400, 문자열 ObjectId가 아니면 404", async () => {
    await expect(resolveSheetRowListAccess(user(), undefined)).resolves.toMatchObject({ error: { status: 400 } });
    await expect(resolveSheetRowListAccess(user(), { $ne: null })).resolves.toMatchObject({ error: { status: 404 } });
    await expect(resolveSheetRowListAccess(user(), [FORM_ID])).resolves.toMatchObject({ error: { status: 404 } });
    await expect(resolveSheetRowListAccess(user(), "nope")).resolves.toMatchObject({ error: { status: 404 } });
  });

  it("지워진 양식·없는 보드는 404", async () => {
    mockState.AltForm[0].isActive = false;
    await expect(resolveSheetRowListAccess(user({ member: true }), FORM_ID)).resolves.toMatchObject({ error: { status: 404 } });
    mockState.AltForm[0].isActive = true;
    mockState.Board = [];
    await expect(resolveSheetRowListAccess(user({ member: true }), FORM_ID)).resolves.toMatchObject({ error: { status: 404 } });
  });

  it("구성원도 승인자도 아니면 403", async () => {
    await expect(resolveSheetRowListAccess(user(), FORM_ID)).resolves.toMatchObject({ error: { status: 403 } });
  });

  it("역할은 있지만 구성원·승인자가 아니고 전체 열람도 아니면 403", async () => {
    await expect(resolveSheetRowListAccess(user({ boardRole: "writer" }), FORM_ID)).resolves.toMatchObject({
      error: { status: 403 },
    });
  });

  it("전체 열람자는 그 양식의 제출 행 전부", async () => {
    const access = await resolveSheetRowListAccess(user({ member: true, viewAll: true }), FORM_ID);
    expect(access.error).toBeUndefined();
    expect(access.viewAll).toBe(true);
    expect(access.query).toEqual({ form: FORM_ID, isActive: true, isDraft: { $ne: true } });
  });

  it("응답자는 자기 행만", async () => {
    const access = await resolveSheetRowListAccess(user({ member: true }), FORM_ID);
    expect(access.query._respondent).toBe("u1");
  });

  it("응답 공유가 켜진 양식의 응답자는 전체 행", async () => {
    mockState.AltForm[0].settings.shareResponses = true;
    const access = await resolveSheetRowListAccess(user({ member: true }), FORM_ID);
    expect(access.query._respondent).toBeUndefined();
    expect(access.query.$or).toBeUndefined();
  });

  it("구성원이 아닌 승인자는 자기가 승인할 행만", async () => {
    const access = await resolveSheetRowListAccess(user({ userId: "approver" }), FORM_ID);
    expect(access.query["_approval.approvers"]).toBe("approver");
  });
});

describe("scalarFieldFilters", () => {
  it("ObjectId 필드의 글자·숫자·참거짓 값만 남긴다", () => {
    const fieldId = "64b000000000000000000003";
    expect(
      scalarFieldFilters({
        [fieldId]: "3교시",
        "64b000000000000000000004": { $ne: "" },
        "64b000000000000000000005": "",
        "data.$where": "x",
      })
    ).toEqual({ [fieldId]: "3교시" });
  });

  it("객체가 아니면 빈 필터", () => {
    expect(scalarFieldFilters("[object Object]")).toEqual({});
    expect(scalarFieldFilters(["a"])).toEqual({});
    expect(scalarFieldFilters(undefined)).toEqual({});
  });
});
