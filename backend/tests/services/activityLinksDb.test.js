/** 활동을 쓸 때 돕는 자료: 학생 찾기, 앞 활동의 답 이어 쓰기, 저장 전 다시 셈하기. 메모리 Mongo에서 컨트롤러를 그대로 부른다. */
jest.mock("../../src/services/notifications.js", () => ({
  isBoardNotificationEnabled: async () => false,
  sendAutoNotification: async () => {},
}));

import mongoose from "mongoose";
import httpMocks from "node-mocks-http";
import { startEvalMongo, stopEvalMongo, EVAL_ACADEMY } from "../../src/alter/eval/mongo.js";
import { AltForm, AltSheet, AltSheetRow, Board, Registration, School, User } from "../../src/models/index.js";
import * as links from "../../src/controllers/activityLinks.js";
import * as rows from "../../src/controllers/altSheetRows.js";

const oid = () => new mongoose.Types.ObjectId();
const plain = (value) => JSON.parse(JSON.stringify(value ?? null));
const call = async (handler, user, req = {}) => {
  const res = httpMocks.createResponse();
  await handler({ user, body: {}, params: {}, query: {}, ...req }, res);
  return { status: res._getStatusCode(), body: plain(res._getData()) };
};
const names = (list) => list.map((one) => one.userName);

let school, board, people, season;
const person = async (userName, role, { user = {}, ...registration } = {}) => {
  const doc = { _id: oid(), userId: `id-${userName}`, userName, auth: "member", isActive: true, schools: [], academyId: EVAL_ACADEMY, academyName: "시험", ...user };
  await User(EVAL_ACADEMY).collection.insertOne(doc);
  if (role) await enroll(doc, role, registration);
  return doc;
};
const enroll = (doc, role, more = {}) =>
  Registration(EVAL_ACADEMY).collection.insertOne({ user: doc._id, userId: doc.userId, userName: doc.userName, role, school: school._id, schoolId: "s1", season, isActivated: true, ...more });

beforeAll(startEvalMongo);
afterAll(stopEvalMongo);
beforeEach(async () => {
  await Promise.all([AltForm, AltSheet, AltSheetRow, Board, Registration, School, User].map((model) => model(EVAL_ACADEMY).deleteMany({})));
  school = await School(EVAL_ACADEMY).create({ schoolId: "s1", schoolName: "시험학교" });
  season = oid();
  const teacher = await person("담임교사", "teacher");
  const mother = await person("어머니", "parent", { user: { isParent: true } });
  people = {
    teacher,
    mother,
    doyun: await person("이도윤", "student", { grade: "2", group: "1", teacher: teacher._id, parents: [{ user: mother._id }], period: { start: "2027-03-02" } }),
    seoa: await person("이서아", "student", { grade: "3", group: "2", period: { start: "2027-03-02" } }),
    gone: await person("이지난", "student", { user: { isActive: false }, grade: "3", group: "2" }),
    stranger: await person("바깥사람", null),
  };
  await enroll(people.doyun, "student", { grade: "1", group: "9", season: oid(), period: { start: "2026-03-02" } });
  const member = ({ _id, userId, userName }) => ({ user: _id, userId, userName });
  board = await Board(EVAL_ACADEMY).create({
    school: school._id, schoolId: "s1", schoolName: "시험학교", name: "업무", slug: `b-${oid()}`, boardMode: "alt", scope: "school", creator: teacher._id, creatorId: teacher.userId, creatorName: teacher.userName,
    members: { groups: { manager: false, teacher: false, student: false }, users: [teacher, mother, people.doyun, people.seoa].map(member) },
  });
});

const makeForm = async (title, fields, settings = {}) => {
  const form = await AltForm(EVAL_ACADEMY).create({ board: board._id, school: school._id, creator: people.teacher._id, title, fields: fields.map((field, order) => ({ permission: "respondent", order, ...field })), settings: { allowMultipleResponses: true, ...settings }, isDraft: false });
  form.sheet = (await AltSheet(EVAL_ACADEMY).create({ form: form._id, board: board._id, school: school._id, name: title }))._id;
  await form.save();
  return form;
};

describe("학생 찾기", () => {
  let form;
  beforeEach(async () => (form = await makeForm("상담 기록", [{ _id: "who", label: "학생", type: "userSelect", validation: { people: "student" } }])));
  const find = (user, q) => call(links.findStudents, user, { query: { form: String(form._id), q } });

  test("답하는 사람은 학교의 학생을 이름으로 찾는다. 학년과 반은 늦은 학기의 것이고, 비활성 계정은 없다", async () => {
    for (const user of [people.teacher, people.seoa]) expect(names((await find(user, "이")).body.students)).toEqual(["이도윤", "이서아"]);
    expect((await find(people.teacher, "도윤")).body.students).toEqual([{ user: String(people.doyun._id), userId: "id-이도윤", userName: "이도윤", grade: "2", group: "1" }]);
  });

  test("찾는 말이 없으면 내 학생만: 담임은 맡은 학생, 학부모는 자녀, 학생은 자기", async () => {
    for (const user of [people.teacher, people.mother]) expect((await find(user)).body).toMatchObject({ students: [], mine: [{ userName: "이도윤", grade: "2" }] });
    expect((await find(people.seoa)).body).toMatchObject({ students: [], mine: [{ userName: "이서아" }] });
  });

  test("학부모 계정은 자녀만 찾는다. 명단을 연 보드면 그 보드의 학생도 찾는다", async () => {
    expect(names((await find(people.mother, "이")).body.students)).toEqual(["이도윤"]);
    await Board(EVAL_ACADEMY).updateOne({ _id: board._id }, { $set: { parentsSeeMembers: true } });
    expect(names((await find(people.mother, "이")).body.students)).toEqual(["이도윤", "이서아"]);
  });

  test("보드를 볼 수 없는 사람에게는 열리지 않는다", async () => {
    expect((await find(people.stranger, "이")).status).toBe(403);
    expect((await call(links.findStudents, people.teacher, { query: { form: "x" } })).status).toBe(400);
  });

  test("학생을 묻지 않는 활동으로는 찾지 못한다", async () => {
    form = await makeForm("설문", [{ _id: "who", label: "사람", type: "userSelect" }]);
    expect((await find(people.teacher, "이")).status).toBe(403);
  });
});

describe("이어 쓰기", () => {
  const TABLE = "| 품목 | 수량 | 단가 | 금액 |\n| --- | --- | --- | --- |\n| 비커 | 10 | 4,200 |   |";
  const product = { table: { product: { left: "수량", right: "단가", target: "금액" } } };
  let ask, settle;
  beforeEach(async () => {
    settle = await makeForm("지출 정산", [
      { _id: "s-title", label: "품의 제목", type: "text" },
      { _id: "s-items", label: "쓴 내역", type: "docResponse", validation: product },
      { _id: "s-asked", label: "품의한 금액", type: "number" },
      { _id: "s-spent", label: "쓴 금액", type: "number", validation: { calc: { op: "sum", field: "s-items", column: "금액" } } },
      { _id: "s-diff", label: "차이", type: "number", validation: { calc: { op: "minus", left: "s-asked", right: "s-spent" } } },
    ]);
    ask = await makeForm(
      "지출 품의",
      [
        { _id: "a-title", label: "제목", type: "text" },
        { _id: "a-items", label: "물품", type: "docResponse", validation: product },
        { _id: "a-sum", label: "합계", type: "number", validation: { calc: { op: "sum", field: "a-items", column: "금액" } } },
        { _id: "a-memo", label: "행정실 메모", type: "text", permission: "owner" },
      ],
      { next: { title: "지출 정산", label: "정산 쓰기", when: "submitted", map: [{ from: "a-title", toLabel: "품의 제목" }, { from: "a-items", toLabel: "쓴 내역" }, { from: "a-sum", to: "s-asked" }, { from: "a-memo", toLabel: "품의 제목" }] } }
    );
  });
  const submit = (user, form, data, from) => call(rows.create, user, { body: { form: String(form._id), data, from } });
  const asked = async (user = people.teacher) => (await submit(user, ask, { "a-title": "실험 재료", "a-items": TABLE, "a-sum": "1" })).body.row;
  const nextOf = async (user, row) => (await call(links.findNext, user, { query: { row: row._id } })).body.next;
  const carryOf = async (user) => (await call(links.findCarry, user, { query: { form: String(settle._id) } })).body;

  test("저장하기 전에 금액과 합계를 다시 셈한다", async () => {
    const row = await asked();
    expect(row.data["a-items"]).toContain("| 비커 | 10 | 4,200 | 42,000 |");
    expect(row.data["a-sum"]).toBe("42000");
  });

  test("낸 응답의 답이 이름으로 이어지고, 교사만 보는 칸은 옮기지 않는다", async () => {
    const row = await asked();
    await AltSheetRow(EVAL_ACADEMY).updateOne({ _id: row._id }, { $set: { "data.a-memo": "비밀" } });
    expect(await nextOf(people.teacher, row)).toEqual({ form: String(settle._id), title: "지출 정산", label: "정산 쓰기", ready: true, made: null, madeIsDraft: false });
    const { sources, items } = await carryOf(people.teacher);
    expect(sources).toEqual(["지출 품의"]);
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ row: row._id, formTitle: "지출 품의", title: "실험 재료", made: false });
    expect(items[0].data).toEqual({ "s-title": "실험 재료", "s-items": row.data["a-items"], "s-asked": "42000" });
  });

  test("이어 쓴 응답은 어디서 왔는지 남고, 차이까지 셈한다. 앞 응답은 이어 쓴 것을 안다", async () => {
    const row = await asked();
    const [{ data }] = (await carryOf(people.teacher)).items;
    const made = (await submit(people.teacher, settle, { ...data, "s-items": TABLE.replace("4,200", "4,000") }, row._id)).body.row;
    expect(made.data).toMatchObject({ "s-spent": "40000", "s-diff": "2000" });
    expect(made._from).toMatchObject({ row: row._id, formTitle: "지출 품의", title: "실험 재료" });
    expect(await nextOf(people.teacher, row)).toMatchObject({ made: made._id, madeIsDraft: false });
    expect((await carryOf(people.teacher)).items[0].made).toBe(true);
  });

  test("남의 응답은 이어지지 않는다", async () => {
    const row = await asked();
    expect(await nextOf(people.seoa, row)).toBeNull();
    expect((await carryOf(people.seoa)).items).toEqual([]);
    expect((await submit(people.seoa, settle, { "s-title": "가로채기" }, row._id)).body.row._from).toBeUndefined();
  });

  test("결재가 끝나야 이어 쓰는 활동은 승인 전에 나오지 않는다", async () => {
    ask.fields.push({ _id: "a-ok", label: "결재", type: "approval", permission: "respondent", order: 9, approvalLine: { steps: [{ order: 0, label: "부장", mode: "pick" }] } });
    ask.settings.next.when = "approved";
    ask.markModified("settings");
    await ask.save();
    const row = await AltSheetRow(EVAL_ACADEMY).create({ sheet: ask.sheet, form: ask._id, board: board._id, _respondent: people.teacher._id, data: { "a-title": "실험 재료", "a-ok": { version: 2, overallStatus: "pending", currentStep: 0, steps: [{ label: "부장", status: "pending", approver: { userId: "x" } }] } }, _submittedAt: new Date() });
    expect(await nextOf(people.teacher, row)).toMatchObject({ ready: false });
    expect((await carryOf(people.teacher)).items).toEqual([]);
    await AltSheetRow(EVAL_ACADEMY).updateOne({ _id: row._id }, { $set: { "data.a-ok.overallStatus": "approved", "data.a-ok.steps.0.status": "approved" } });
    expect(await nextOf(people.teacher, row)).toMatchObject({ ready: true });
  });

  test("맨 먼저 옮기는 답이 비어 있으면 이어 쓸 일이 없다: 출장이 아닌 근무 신청", async () => {
    const row = await asked();
    expect(await nextOf(people.teacher, row)).toMatchObject({ title: "지출 정산" });
    await AltSheetRow(EVAL_ACADEMY).updateOne({ _id: row._id }, { $set: { "data.a-title": "" } });
    expect(await nextOf(people.teacher, row)).toBeNull();
    expect((await carryOf(people.teacher)).items).toEqual([]);
  });

  test("다음 활동이 없어지면 단추도 없다", async () => {
    const row = await asked();
    await AltForm(EVAL_ACADEMY).updateOne({ _id: settle._id }, { $set: { isActive: false } });
    expect(await nextOf(people.teacher, row)).toBeNull();
  });
});
