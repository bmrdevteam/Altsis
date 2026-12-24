/**
 * 보드 활동 내려받기(GET /alt-forms/:id/export) → 올리기(POST /alt-forms/import) 왕복(#2777).
 * 손으로 쓴 파일을 올리고, 내려받고, 그 파일을 다시 올려 내려받은 것이 서로 같은지 메모리 Mongo로 본다.
 * 파일에 없는 설정을 서버가 기본값으로 채운 것은 같은 것으로 본다(아래 SERVER_FILLED 표에 있는 것만).
 * 왕복에서 달라지는 것으로 확인된 것은 맨 아래 「알려진 차이」가 지금 동작 그대로 적어 둔다.
 */
// 알림 모듈은 웹소켓·수강 컨트롤러까지 불러와 jest가 읽지 못한다(docIssueFlowDb.test.js와 같은 처리). 왕복은 알림을 보내지 않는다.
jest.mock("../../src/services/notifications.js", () => ({ isBoardNotificationEnabled: async () => false }));
jest.mock("../../src/services/formAiChat.js", () => ({
  ...jest.requireActual("../../src/services/formAiChat.js"),
  // AI 대화 칸을 올릴 수 있는지는 학원의 AI 설정·학기 권한이 정한다. 왕복과 상관없는 문이라 열어 둔다.
  assertNewAiChatFieldsAllowed: async () => {},
}));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheet, Board } from "../../src/models/index.js";
import * as altForms from "../../src/controllers/altForms.js";
import { REQUIRED_FIELD_TYPES, conditionalFields, discussionForm, quizForm, reservationForm } from "../fixtures/templateRoundTripForms.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value));

let user;
let board;
beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  user = { _id: oid(), academyId: EVAL_ACADEMY, userId: "sample-owner", userName: "시험관리자", auth: "member", schools: [] };
  board = await Board(EVAL_ACADEMY).create({ school: oid(), schoolId: "sample-school", schoolName: "시험학교", name: "[시험] 템플릿 보드", slug: `template-${oid()}`, creator: user._id });
});

const call = async (handler, req) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData()) };
};
/** 올리기. 화면처럼 파일 내용을 JSON으로 보낸다. */
const upload = async (formData, target = board) => {
  const { status, body } = await call(altForms.importForm, { body: { board: String(target._id), formData: plain(formData) } });
  expect({ status, message: body.message }).toEqual({ status: 200, message: undefined });
  return body;
};
/** 내려받기. 화면이 파일로 저장하는 `formData`. */
const download = async (formId) => {
  const { status, body } = await call(altForms.exportForm, { params: { _id: String(formId) } });
  expect(status).toBe(200);
  return body.formData;
};
/** 파일 → 올리기 → 내려받기 → 올리기 → 내려받기. */
const roundTrip = async (file) => {
  const first = await upload(file);
  const firstFile = await download(first.form._id);
  const second = await upload(firstFile);
  const secondFile = await download(second.form._id);
  return { first, firstFile, second, secondFile };
};

/** 두 값이 다른 자리. 배열 번호는 `[]`로 뭉쳐 「어느 칸이든」으로 읽는다. */
const differences = (before, after, path = "") => {
  const isObject = (value) => value !== null && typeof value === "object";
  if (!isObject(before) || !isObject(after) || Array.isArray(before) !== Array.isArray(after)) {
    return JSON.stringify(before) === JSON.stringify(after) ? [] : [{ path, before, after }];
  }
  if (Array.isArray(before)) {
    if (before.length !== after.length) return [{ path, before: `${before.length}개`, after: `${after.length}개` }];
    return before.flatMap((item, index) => differences(item, after[index], `${path}[]`));
  }
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap((key) => differences(before[key], after[key], path ? `${path}.${key}` : key));
};

/**
 * 파일에 없을 때 서버가 채우는 값. 이 표에 있는 자리·값만 「같은 것」으로 본다.
 * `_id`는 Mongoose가 목록 안 문서마다 붙이는 번호로, 내려받은 파일에 그대로 실리고 올릴 때 일부가 새로 붙는다(값은 보지 않는다).
 */
const SERVER_FILLED = {
  "fields[].permission": "respondent",
  "fields[].visibleToRespondent": false,
  "fields[].required": false,
  "fields[].content": "",
  "fields[].points": 0,
  "fields[].links[].title": "",
  "fields[].links[].ogTitle": "",
  "fields[].links[].ogDescription": "",
  "fields[].links[].ogImage": "",
  "fields[].approvalLine.steps[].mode": "pick",
  rubrics: [],
  approvalGroups: [],
  "settings.allowResubmit": false,
  "settings.allowMultipleResponses": false,
  "settings.requiredMode": false,
  "settings.quizMode": false,
  "settings.assessmentMode": false,
  "settings.directInputMode": false,
  "settings.shareResponses": false,
  "settings.showOwnerFields": false,
  "settings.showOwnResponse": true,
};
const isInnerId = (path) => /(^|\.|\])_id$/.test(path);
const isServerFilled = ({ path, before, after }) =>
  isInnerId(path) || (before === undefined && path in SERVER_FILLED && JSON.stringify(SERVER_FILLED[path]) === JSON.stringify(after));
/** 서버가 채운 것 말고 달라진 자리. */
const realDifferences = (before, after) => differences(before, after).filter((one) => !isServerFilled(one));

/** 저장된 활동에서 「이 활동이 어디에 누구 것으로 있는지」를 뺀 나머지. 칸 id는 올릴 때마다 새로 붙는다. */
const storedShape = async (formId) => {
  const { _id, board: _board, school, creator, creatorId, creatorName, sheet, createdAt, updatedAt, __v, ...rest } = plain(await AltForm(EVAL_ACADEMY).findById(formId).lean());
  const withoutIds = (value) =>
    Array.isArray(value) ? value.map(withoutIds) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== "_id").map(([key, inner]) => [key, withoutIds(inner)])) : value;
  return withoutIds(rest);
};

describe("시험 자료", () => {
  const files = [reservationForm(EVAL_ACADEMY), discussionForm(), quizForm()];
  const fields = files.flatMap((file) => file.fields);

  test("템플릿 20종에 쓰인 항목 종류가 모두 들어 있다", () => {
    const types = new Set(fields.map((field) => field.type));
    expect(REQUIRED_FIELD_TYPES.filter((type) => !types.has(type))).toEqual([]);
  });

  test("채점 기준표·겹침 방지·허용 요일·관리자 입력 칸이 들어 있다", () => {
    const rubricIds = files.flatMap((file) => (file.rubrics || []).map((rubric) => rubric.id));
    expect(rubricIds.length).toBeGreaterThan(0);
    expect(fields.some((field) => field.gradingMethod === "rubric" && field.rubricIds.every((id) => rubricIds.includes(id)))).toBe(true);
    expect(fields.some((field) => field.duplicateCheck?.enabled)).toBe(true);
    expect(fields.some((field) => field.validation?.allowedDays?.length)).toBe(true);
    expect(fields.some((field) => field.permission === "owner" && field.visibleToRespondent)).toBe(true);
    expect(fields.some((field) => field.permission === "owner" && field.visibleToRespondent === false)).toBe(true);
  });
});

describe.each([
  ["강의실 신청(겹침 방지·허용 요일·결재·회람·관리자 입력 칸)", () => reservationForm(EVAL_ACADEMY)],
  ["토론 활동지(채점 기준표·문서 작성·AI 대화·요일마다)", discussionForm],
  ["안전 교육 확인(퀴즈)", quizForm],
])("왕복: %s", (_name, makeFile) => {
  test("올린 파일과 내려받은 파일이 같다(서버가 채운 기본값만 다르다)", async () => {
    const file = makeFile();
    const { firstFile } = await roundTrip(file);
    expect(realDifferences(file, firstFile)).toEqual([]);
  });

  test("내려받은 파일을 다시 올려 내려받으면 같은 파일이 나온다", async () => {
    const { firstFile, secondFile } = await roundTrip(makeFile());
    expect(realDifferences(firstFile, secondFile)).toEqual([]);
    expect(realDifferences(secondFile, firstFile)).toEqual([]);
  });

  test("저장된 활동도 같고, 올릴 때마다 빈 기록 시트가 하나 생긴다", async () => {
    const { first, second } = await roundTrip(makeFile());
    expect(await storedShape(second.form._id)).toEqual(await storedShape(first.form._id));
    expect(second.form._id).not.toBe(first.form._id);
    const sheets = await AltSheet(EVAL_ACADEMY).find({ form: { $in: [first.form._id, second.form._id] } }).lean();
    expect(sheets.map((sheet) => sheet.name)).toEqual([makeFile().title, makeFile().title]);
  });
});

describe("올리기가 받지 않는 파일", () => {
  test("다른 학원의 첨부 파일 키가 든 파일은 400이다", async () => {
    const file = reservationForm("other-academy");
    const { status } = await call(altForms.importForm, { body: { board: String(board._id), formData: file } });
    expect(status).toBe(400);
    expect(await AltForm(EVAL_ACADEMY).countDocuments({ board: board._id })).toBe(0);
  });
});

/**
 * 알려진 차이(#2777 조사). 왕복하면 원본과 달라지는 것을 지금 동작 그대로 적는다.
 * 이 시험은 고쳐야 할 동작을 「맞다」고 하는 것이 아니라, 변환기를 만들 때(다음 이슈) 무엇이 바뀌는지 알리려는 것이다.
 * 동작을 고치면 여기 기대값을 함께 바꾼다.
 */
describe("알려진 차이", () => {
  const createStored = (extra) =>
    AltForm(EVAL_ACADEMY).create({ board: board._id, school: board.school, creator: user._id, creatorId: user.userId, creatorName: user.userName, title: "[시험] 조퇴·외출 신청", fields: conditionalFields(), ...extra });

  test("조건부 표시: 파일에 칸 id가 없어, 다시 올리면 조건이 없는 칸을 가리킨다", async () => {
    const original = await createStored();
    const file = await download(original._id);
    expect(file.fields.every((field) => !("_id" in field))).toBe(true);
    expect(file.fields[1].displayCondition.conditions[0].fieldId).toBe("field-kind");

    const { form } = await upload(file);
    const newIds = form.fields.map((field) => field._id);
    expect(newIds).not.toContain("field-kind");
    // 조건은 옛 칸 id를 그대로 들고 있다. 복제(services/altFormClone.js remapDisplayCondition)는 새 id로 바꿔 준다.
    expect(form.fields[1].displayCondition.conditions[0].fieldId).toBe("field-kind");
  });

  test("비공개·멤버 제한·작성 권한·활동 종류는 파일에 실리지 않아, 올리면 공개 활동이 된다", async () => {
    const member = { user: oid(), userId: "sample-student-01", userName: "시험학생01" };
    const original = await createStored({
      isDraft: true,
      members: { groups: { teacher: true }, users: [member] },
      writers: { groups: { manager: true }, users: [] },
    });
    const file = await download(original._id);
    expect(Object.keys(file).sort()).toEqual(["approvalGroups", "description", "fields", "rubrics", "settings", "title"]);

    const { form } = await upload(file);
    expect(form.isDraft).toBe(false);
    expect(form.members).toBeUndefined();
    expect(form.writers).toBeUndefined();
    expect(form.kind).toBe("form");
  });

  test("결재자·회람 대상·결재 그룹 구성원의 계정과 이름이 파일에 그대로 실린다", async () => {
    const file = await download((await upload(reservationForm(EVAL_ACADEMY))).form._id);
    const text = JSON.stringify(file);
    expect(text).toContain("sample-teacher-01");
    expect(text).toContain("시험교사02");
    expect(file.fields.find((field) => field.type === "approval").approvalLine.steps[1].approver).toMatchObject({ userId: "sample-teacher-01", userName: "시험교사01" });
    expect(file.approvalGroups[0].members[0].user).toMatchObject({ userId: "sample-teacher-01" });
  });
});
