/**
 * 보드 활동 내려받기(GET /alt-forms/:id/export) → 올리기(POST /alt-forms/import) 왕복(#2777, #2778).
 * 손으로 쓴 파일을 올리고, 내려받고, 그 파일을 다시 올려 내려받은 것이 서로 같은지 메모리 Mongo로 본다.
 * 파일에 없는 설정을 서버가 기본값으로 채운 것은 같은 것으로 본다(아래 SERVER_FILLED 표에 있는 것만).
 * 내려받기는 사람 정보를 싣지 않는다(#2778 변환기). 그래서 손으로 쓴 파일과 견줄 때는 사람 정보를 뺀 모양(withoutPeople)과 견준다.
 * #2777이 「알려진 차이」로 적어 둔 셋은 변환기가 없앴고, 맨 아래 「변환기가 없앤 차이」가 새 동작을 적어 둔다.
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
 * `_id`는 칸 id다. 내려받은 파일에 실리고(조건부 표시를 잇는 데 쓴다) 올릴 때마다 새로 붙는다(값은 보지 않는다).
 * 목록 안 문서마다 Mongoose가 붙이는 번호는 이제 파일에 실리지 않는다.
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
  kind: "form",
};
const isInnerId = (path) => /(^|\.|\])_id$/.test(path);
const isServerFilled = ({ path, before, after }) =>
  isInnerId(path) || (before === undefined && path in SERVER_FILLED && JSON.stringify(SERVER_FILLED[path]) === JSON.stringify(after));
/** 서버가 채운 것 말고 달라진 자리. */
const realDifferences = (before, after) => differences(before, after).filter((one) => !isServerFilled(one));

/**
 * 내려받기가 빼는 사람 정보를 뺀 모양. 결재 단계의 이름·순서·방식과 회람의 방식, 결재 그룹의 이름·종류는 남는다.
 * 「지정」(fixed)이던 사람이 빠지면 다시 지정해야 제출할 수 있어 비공개(isDraft)로 실린다.
 */
const withoutPeople = (shape) => {
  const copy = plain(shape);
  let removedFixed = false;
  const emptyReaders = (circulation) => {
    if (!circulation) return;
    if (circulation.mode === "fixed" && circulation.users?.length) removedFixed = true;
    circulation.users = [];
  };
  for (const field of copy.fields || []) {
    for (const step of field.approvalLine?.steps || []) {
      if (step.approver && step.mode === "fixed") removedFixed = true;
      delete step.approver;
    }
    emptyReaders(field.approvalLine?.circulation);
    emptyReaders(field.circulation);
  }
  for (const group of copy.approvalGroups || []) group.members = [];
  copy.isDraft = copy.isDraft === true || removedFixed;
  return copy;
};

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
    expect(realDifferences(withoutPeople(file), firstFile)).toEqual([]);
  });

  test("내려받은 파일을 다시 올려 내려받으면 같은 파일이 나온다", async () => {
    const { firstFile, secondFile } = await roundTrip(makeFile());
    expect(realDifferences(firstFile, secondFile)).toEqual([]);
    expect(realDifferences(secondFile, firstFile)).toEqual([]);
  });

  test("저장된 활동도 같고, 올릴 때마다 빈 기록 시트가 하나 생긴다", async () => {
    const { first, second } = await roundTrip(makeFile());
    // 첫 활동은 손으로 쓴 파일(사람 정보가 든 예전 모양)로 만들었고, 둘째는 내려받은 파일로 만들었다.
    expect(await storedShape(second.form._id)).toEqual(withoutPeople(await storedShape(first.form._id)));
    expect(second.form._id).not.toBe(first.form._id);
    const sheets = await AltSheet(EVAL_ACADEMY).find({ form: { $in: [first.form._id, second.form._id] } }).lean();
    expect(sheets.map((sheet) => sheet.name)).toEqual([makeFile().title, makeFile().title]);
  });
});

describe("올리기가 받지 않는 파일", () => {
  const refused = async (formData) => {
    const { status, body } = await call(altForms.importForm, { body: { board: String(board._id), formData } });
    expect(await AltForm(EVAL_ACADEMY).countDocuments({ board: board._id })).toBe(0);
    return { status, message: body.message };
  };

  test("다른 학원의 첨부 파일 키가 든 파일은 400이다", async () => {
    expect(await refused(reservationForm("other-academy"))).toEqual({ status: 400, message: "ATTACHMENTS_INVALID" });
  });

  test("웹앱 활동 파일은 400이다(본문이 이 형식에 실리지 않아 보통 활동으로 바꿔 만들지 않는다)", async () => {
    expect(await refused({ ...quizForm(), kind: "app" })).toEqual({ status: 400, message: "KIND_INVALID" });
  });

  test("활동 파일이 아닌 것은 400이다", async () => {
    expect(await refused(null)).toEqual({ status: 400, message: "FORMDATA_INVALID" });
    expect(await refused({ title: "칸이 목록이 아님", fields: "없음" })).toEqual({ status: 400, message: "FORMDATA_INVALID" });
  });
});

describe("이미 받아 둔 파일(#2778 이전 모양)", () => {
  test("칸 id·kind·isDraft가 없고 사람 정보가 든 파일도 전과 같이 올라간다", async () => {
    const file = reservationForm(EVAL_ACADEMY);
    expect(Object.keys(file).sort()).toEqual(["approvalGroups", "description", "fields", "settings", "title"]);
    const { form } = await upload(file);
    expect(form.isDraft).toBe(false);
    expect(form.kind).toBe("form");
    expect(form.members).toBeUndefined();
    expect(form.fields.find((field) => field.type === "approval").approvalLine.steps[1].approver).toMatchObject({ userId: "sample-teacher-01", userName: "시험교사01" });
    expect(form.fields.find((field) => field.type === "circulation").circulation.users.map((one) => one.userId)).toEqual(["sample-teacher-02", "sample-teacher-03"]);
    expect(form.approvalGroups[0].members[0].user).toMatchObject({ userId: "sample-teacher-01" });
    expect(form.fields[0].attachments[0].key).toBe(`${EVAL_ACADEMY}/forms/sample-room-rules.pdf`);
  });

  test("칸 id가 없는 파일의 조건부 표시는 전과 같이 적힌 그대로 들어간다", async () => {
    const fields = conditionalFields().map(({ _id, ...field }) => field);
    const { form } = await upload({ title: "[시험] 예전 파일", fields });
    expect(form.fields[1].displayCondition.conditions[0].fieldId).toBe("field-kind");
  });
});

/**
 * #2777 조사가 「알려진 차이」로 적어 둔 셋. 변환기(services/templateConverter)가 없앴다.
 * 내려받기·올리기·복제가 같은 변환기를 쓰므로, 여기 기대값은 복제의 동작과 같아야 한다.
 */
describe("변환기가 없앤 차이", () => {
  const createStored = (extra) =>
    AltForm(EVAL_ACADEMY).create({ board: board._id, school: board.school, creator: user._id, creatorId: user.userId, creatorName: user.userName, title: "[시험] 조퇴·외출 신청", fields: conditionalFields(), ...extra });

  test("조건부 표시: 파일에 칸 id가 실리고, 다시 올리면 조건이 새 칸 id를 가리킨다", async () => {
    const original = await createStored();
    const file = await download(original._id);
    expect(file.fields.map((field) => field._id)).toEqual(["field-kind", "field-return"]);
    expect(file.fields[1].displayCondition.conditions[0].fieldId).toBe("field-kind");

    const { form } = await upload(file);
    const newIds = form.fields.map((field) => field._id);
    expect(newIds).not.toContain("field-kind");
    expect(form.fields[1].displayCondition.conditions[0].fieldId).toBe(newIds[0]);
    // 같은 파일을 두 번 올려도 칸 id가 겹치지 않는다.
    const again = await upload(file);
    expect(again.form.fields.map((field) => field._id).filter((id) => newIds.includes(id))).toEqual([]);
  });

  test("비공개·역할 묶음의 멤버 제한·작성 권한·활동 종류가 파일에 실리고, 올리면 그대로 만들어진다", async () => {
    const member = { user: oid(), userId: "sample-student-01", userName: "시험학생01" };
    const original = await createStored({
      isDraft: true,
      members: { groups: { teacher: true }, users: [member] },
      writers: { groups: { manager: true }, users: [] },
    });
    const file = await download(original._id);
    expect(Object.keys(file).sort()).toEqual(["approvalGroups", "description", "fields", "isDraft", "kind", "members", "rubrics", "settings", "title", "writers"]);
    expect(file).toMatchObject({ isDraft: true, kind: "form", members: { groups: { manager: false, teacher: true, student: false }, users: [] }, writers: { groups: { manager: true, teacher: false, student: false }, users: [] } });
    expect(JSON.stringify(file)).not.toContain("sample-student-01");

    const { form } = await upload(file);
    expect(form.isDraft).toBe(true);
    expect(form.members).toMatchObject({ groups: { manager: false, teacher: true, student: false }, users: [] });
    expect(form.writers).toMatchObject({ groups: { manager: true, teacher: false, student: false }, users: [] });
    expect(form.kind).toBe("form");
  });

  test("사람만으로 멤버를 제한한 공개 활동은 비공개로 실린다(사람을 빼면 보드 전체에 열리므로)", async () => {
    const member = { user: oid(), userId: "sample-student-01", userName: "시험학생01" };
    const original = await createStored({ isDraft: false, members: { groups: {}, users: [member] } });
    const file = await download(original._id);
    expect(file.members).toBeUndefined();
    expect(file.isDraft).toBe(true);
    expect((await upload(file)).form.isDraft).toBe(true);
  });

  test("제한이 없는 공개 활동은 공개로 올라간다", async () => {
    const file = await download((await createStored())._id);
    expect(file.isDraft).toBe(false);
    expect((await upload(file)).form.isDraft).toBe(false);
  });

  test("결재자·회람 대상·결재 그룹 구성원의 계정과 이름이 파일에 실리지 않고, 단계의 이름과 방식은 남는다", async () => {
    const file = await download((await upload(reservationForm(EVAL_ACADEMY))).form._id);
    const text = JSON.stringify(file);
    for (const personal of ["sample-teacher-0", "시험교사0", "00000000000000000000000"]) expect(text).not.toContain(personal);
    expect(file.fields.find((field) => field.type === "approval").approvalLine.steps).toEqual([
      { order: 0, label: "담당", mode: "pick" },
      { order: 1, label: "부장", mode: "fixed" },
    ]);
    expect(file.fields.find((field) => field.type === "circulation").circulation).toEqual({ mode: "fixed", users: [] });
    expect(file.approvalGroups).toEqual([
      { id: "group-facility", title: "시설 담당", kind: "approver", members: [] },
      { id: "group-notice", title: "알림 받는 사람", kind: "circulation", members: [] },
    ]);
    // 지정 결재자가 빠진 활동은 다시 지정해야 제출할 수 있어 비공개로 실린다.
    expect(file.isDraft).toBe(true);
  });

  test("목록 안 문서의 번호(_id)는 칸 id 말고는 파일에 실리지 않는다", async () => {
    const file = await download((await upload(reservationForm(EVAL_ACADEMY))).form._id);
    const paths = [];
    const walk = (value, path) => {
      if (Array.isArray(value)) return value.forEach((item) => walk(item, `${path}[]`));
      if (value && typeof value === "object") for (const [key, inner] of Object.entries(value)) walk(inner, path ? `${path}.${key}` : key);
      else paths.push(path);
    };
    walk(file, "");
    expect([...new Set(paths.filter((path) => /(^|\.)_id$/.test(path)))]).toEqual(["fields[]._id"]);
  });
});
