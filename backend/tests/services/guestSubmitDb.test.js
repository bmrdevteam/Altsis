/**
 * 계정 없이 내기(services/guest): 누가 켜는지, 로그인 없이 무엇이 보이고 무엇만 저장되는지, 접수증과 지우는 날. 메모리 Mongo로 본다.
 */
jest.mock("../../src/_s3/fileBucket.js", () => require("../helpers/driveWorld.js").mockBucket());
jest.mock("../../src/_database/redis/index.js", () => require("../helpers/driveWorld.js").mockRedis());
jest.mock("../../src/models/Academy.js", () => require("../helpers/driveWorld.js").mockAcademy());
jest.mock("../../src/services/altFormCalendar.js", () => ({ syncFormCalendar: async () => {} }));

import mongoose from "mongoose";
import * as guests from "../../src/controllers/guests.js";
import { AltForm, AltFormDupCounter, AltSheetRow } from "../../src/models/index.js";
import { GuestLink } from "../../src/models/GuestLink.js";
import { removeAltForm } from "../../src/services/altFormRemoval.js";
import { eraseExpired } from "../../src/services/guest/erase.js";
import { addMonths, eraseDay } from "../../src/services/guest/eraseDay.js";
import { decideParentApi } from "../../src/services/parentAccess.js";
import { academy, driveWorld } from "../helpers/driveWorld.js";
import { call } from "../helpers/packWorld.js";

const world = driveWorld();
const { HOME, models } = world;
const DAY = 24 * 60 * 60 * 1000;
const oid = () => new mongoose.Types.ObjectId();

let manager;
let field;
const makeForm = async ({ more = [], settings = {}, ...rest } = {}) => {
  const ask = (label, type, extra = {}) => ({ _id: oid(), label, type, permission: "respondent", visibleToRespondent: true, ...extra });
  field = {
    name: ask("이름", "text", { required: true }),
    day: ask("날짜", "radio", { required: true, options: ["16일", "23일"], duplicateCheck: { enabled: true, mode: "free", allowedCount: 1 } }),
    people: ask("함께 오는 사람", "number"),
    memo: { ...ask("내부 메모", "text"), permission: "owner", visibleToRespondent: false },
    result: { ...ask("결과", "text"), permission: "owner", visibleToRespondent: true },
  };
  const made = await AltForm(HOME).create({ board: world.board._id, school: world.school._id, creator: manager._id, title: "입학 설명회 신청", fields: [...Object.values(field), ...more.map(([label, type, extra]) => ask(label, type, extra))], settings, isDraft: false, sheet: oid(), ...rest });
  return made;
};
const link = (handler, user, form, body = {}) => call(handler, user, { params: { form: String(form._id) }, body });
const parts = (path, name) => {
  const [academyId, value] = path.split("/");
  return { academyId, [name]: value };
};
const openForm = async (form, body) => {
  const answer = await link(guests.saveLink, manager, form, body);
  expect({ status: answer.status, code: answer.body.code }).toEqual({ status: 200, code: undefined });
  return answer.body.link;
};
const visit = (opened) => call(guests.view, undefined, { params: parts(opened.path, "secret") });
const submit = (opened, data, agree = true) => call(guests.submit, undefined, { params: parts(opened.path, "secret"), body: { data, agree } });
const receipt = (handler, path, body) => call(handler, undefined, { params: parts(path, "key"), body });
const good = (more = {}) => ({ [field.name._id]: "정다은", [field.day._id]: "16일", [field.people._id]: 2, ...more });
const rows = () => AltSheetRow(HOME).find({}).lean();

beforeEach(async () => {
  await Promise.all([GuestLink, AltForm, AltSheetRow, AltFormDupCounter].map((model) => model(HOME).deleteMany({})));
  await models.School(HOME).updateOne({ _id: world.school._id }, { guestSubmitEnabled: true });
  manager = world.people.manager;
});

describe("켜기", () => {
  test("학교가 켜지 않았으면 아무도 켤 수 없고, 열려 있던 링크도 닫힌다", async () => {
    const form = await makeForm();
    const opened = await openForm(form);
    await models.School(HOME).updateOne({ _id: world.school._id }, { guestSubmitEnabled: false, shareEnabled: true });
    expect(await link(guests.saveLink, manager, form)).toMatchObject({ status: 403, body: { code: "GUEST_OFF_AT_SCHOOL" } });
    expect((await visit(opened)).status).toBe(404);
  });

  test("활동을 고칠 수 없는 사람은 링크를 보지도 켜지도 못한다", async () => {
    const form = await makeForm();
    const stranger = { _id: oid(), userId: "x", academyId: HOME, auth: "member", schools: [] };
    for (const handler of [guests.findLink, guests.saveLink, guests.removeLink]) expect((await link(handler, stranger, form)).status).toBe(403);
  });

  test("계정이 있어야 답할 수 있는 칸이 필수면 켜지지 않고, 선택이면 알려 준 뒤 밖에서 뺀다", async () => {
    const needed = await makeForm({ more: [["보호자 서명", "signature", { required: true }]] });
    expect(await link(guests.saveLink, manager, needed)).toMatchObject({ status: 409, body: { code: "GUEST_FIELD_UNSUPPORTED", params: { label: "보호자 서명" } } });
    const optional = await makeForm({ more: [["첨부", "file"]] });
    expect((await link(guests.saveLink, manager, optional)).body.leftOut).toEqual(["첨부"]);
  });

  test("퀴즈, 직접 입력, 비공개 활동은 켜지지 않는다", async () => {
    for (const [more, code] of [[{ settings: { quizMode: true } }, "GUEST_MODE_UNSUPPORTED"], [{ settings: { directInputMode: true } }, "GUEST_MODE_UNSUPPORTED"], [{ isDraft: true }, "GUEST_ONLY_PUBLIC"]]) {
      expect(await link(guests.saveLink, manager, await makeForm(more))).toMatchObject({ status: 409, body: { code } });
    }
  });

  test("껐다 켜면 새 주소이고 접수번호는 이어진다. 보관 기간은 36개월까지다", async () => {
    const form = await makeForm({ settings: {} });
    const first = await openForm(form);
    await submit(first, good());
    await link(guests.removeLink, manager, form);
    expect((await visit(first)).status).toBe(404);
    const second = await openForm(form);
    expect(second.path).not.toBe(first.path);
    expect((await submit(second, good({ [field.day._id]: "23일" }))).status).toBe(200);
    expect((await rows()).map((row) => row._guest.no).sort()).toEqual([1, 2]);
    expect(await link(guests.saveLink, manager, form, { keepMonths: 37 })).toMatchObject({ status: 400, body: { code: "GUEST_KEEP_INVALID" } });
  });
});

describe("밖에서 보기", () => {
  test("답할 문항과 동의할 내용만 보인다. 교사의 칸, 만든 사람, 보드는 나가지 않는다", async () => {
    const form = await makeForm({ more: [["안내", "content", { content: "강당으로 오세요" }]] });
    const { status, body } = await visit(await openForm(form, { purpose: "설명회 좌석 준비", keepMonths: 3 }));
    expect(status).toBe(200);
    expect(body.fields.map(({ label }) => label)).toEqual(["이름", "날짜", "함께 오는 사람", "안내"]);
    expect(body.notice).toMatchObject({ purpose: "설명회 좌석 준비", keepMonths: 3, items: ["이름", "날짜", "함께 오는 사람"], eraseOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(body.seats).toEqual({ [field.day._id]: { "16일": 1, "23일": 1 } });
    const text = JSON.stringify(body);
    for (const hidden of ["내부 메모", "결과", String(manager._id), String(world.board._id), "duplicateCheck"]) expect(text).not.toContain(hidden);
  });

  test("마감한 활동은 문항 없이 끝났다고만 알린다", async () => {
    const form = await makeForm();
    const opened = await openForm(form);
    await AltForm(HOME).updateOne({ _id: form._id }, { "settings.closeAt": new Date(Date.now() - DAY) });
    const { body } = await visit(opened);
    expect(body).toMatchObject({ state: "closed", title: "입학 설명회 신청" });
    expect(body.fields).toBeUndefined();
    expect(await submit(opened, good())).toMatchObject({ status: 403, body: { code: "GUEST_CLOSED" } });
  });

  test("꺼진 학원, 틀린 주소, 기한이 지난 링크는 까닭을 가르지 않고 404다", async () => {
    const opened = await openForm(await makeForm());
    expect((await call(guests.view, undefined, { params: { academyId: HOME, secret: "0".repeat(64) } })).status).toBe(404);
    expect((await call(guests.view, undefined, { params: { academyId: HOME, secret: { $ne: null } } })).status).toBe(404);
    academy.doc.isActivated = false;
    expect((await visit(opened)).status).toBe(404);
    academy.doc.isActivated = true;
    await GuestLink(HOME).updateMany({}, { expiresAt: new Date(Date.now() - 1000) });
    expect((await visit(opened)).status).toBe(404);
  });
});

describe("내기", () => {
  test("동의하지 않으면 저장하지 않는다", async () => {
    const opened = await openForm(await makeForm());
    for (const agree of [false, null, "true"]) expect(await submit(opened, good(), agree)).toMatchObject({ status: 400, body: { code: "GUEST_CONSENT_REQUIRED" } });
    expect(await rows()).toEqual([]);
  });

  test("답하는 칸만 저장하고, 교사의 칸과 모르는 칸은 버린다. 접수증 글자는 해시로만 남는다", async () => {
    const opened = await openForm(await makeForm());
    const { body } = await submit(opened, good({ [field.memo._id]: "합격", _assessment: { score: 100 }, nope: 1 }));
    const [row] = await rows();
    expect(Object.keys(row.data).sort()).toEqual([field.name._id, field.day._id, field.people._id].map(String).sort());
    expect(row).toMatchObject({ _respondentName: "#1", isDraft: false, _guest: { no: 1, agreedAt: expect.any(Date), purpose: "입학 설명회 신청" } });
    expect(row._respondent).toBeUndefined();
    expect(JSON.stringify(row)).not.toContain(body.receipt.split("/")[1]);
  });

  test("필수가 비었거나, 없는 보기거나, 모양이 틀리거나, 너무 길면 받지 않는다", async () => {
    const opened = await openForm(await makeForm());
    const bad = [{ [field.name._id]: " " }, { [field.day._id]: "30일" }, { [field.people._id]: "둘" }, { [field.name._id]: { $gt: "" } }, { [field.name._id]: "가".repeat(501) }];
    for (const more of bad) expect((await submit(opened, good(more))).status).toBe(400);
    expect(await rows()).toEqual([]);
  });

  test("자리가 하나면 한 사람만 낸다. 함께 눌러도 그렇다", async () => {
    const opened = await openForm(await makeForm());
    const answers = await Promise.all([1, 2, 3, 4].map(() => submit(opened, good())));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409, 409, 409]);
    expect((await visit(opened)).body.seats[field.day._id]["16일"]).toBe(0);
  });

  test("카운터의 정원은 여럿이 함께 눌러도 넘지 않는다", async () => {
    const opened = await openForm(await makeForm({ more: [["정원", "counter", { validation: { maxCount: 2 } }]] }));
    await AltForm(HOME).updateMany({}, { $set: { "fields.1.duplicateCheck.enabled": false } });
    const answers = await Promise.all(Array.from({ length: 12 }, () => submit(opened, good())));
    const codes = answers.map((one) => one.status);
    expect([codes.filter((code) => code === 409).length, (await rows()).length]).toEqual([10, 2]);
  });
});

describe("접수증", () => {
  const submitted = async (settings) => {
    const form = await makeForm({ settings });
    const opened = await openForm(form);
    return { form, opened, path: (await submit(opened, good())).body.receipt };
  };

  test("낸 답과 교사가 알려 주기로 한 답이 보이고, 메모는 보이지 않는다", async () => {
    const { path } = await submitted();
    await AltSheetRow(HOME).updateOne({}, { [`data.${field.result._id}`]: "2층 시청각실", [`data.${field.memo._id}`]: "대기 1번" });
    const { status, body } = await receipt(guests.receipt, path);
    expect(status).toBe(200);
    expect(body).toMatchObject({ no: 1, edit: null, data: { [field.name._id]: "정다은", [field.result._id]: "2층 시청각실" } });
    expect(JSON.stringify(body)).not.toMatch(/대기 1번|내부 메모|keyHash/);
  });

  test("「응답 수정」을 켠 활동만 고칠 수 있고, 옮긴 자리는 풀린다", async () => {
    expect((await receipt(guests.edit, (await submitted()).path, { data: good() })).status).toBe(403);
    const { opened, path } = await submitted({ allowResubmit: true });
    expect((await receipt(guests.edit, path, { data: good({ [field.day._id]: "23일" }) })).status).toBe(200);
    expect((await submit(opened, good())).status).toBe(200);
    expect((await submit(opened, good({ [field.day._id]: "23일" }))).status).toBe(409);
  });

  test("고쳐서 가려진 칸의 옛 답은 지우고, 교사가 적은 답은 남긴다", async () => {
    const ride = oid();
    const form = await makeForm({ settings: { allowResubmit: true }, more: [["차량", "radio", { _id: ride, options: ["네", "아니요"] }], ["차량 번호", "text", { displayCondition: { enabled: true, conditions: [{ fieldId: String(ride), operator: "equals", value: "네" }] } }]] });
    const plate = form.fields.find(({ label }) => label === "차량 번호")._id;
    const { receipt: path } = (await submit(await openForm(form), good({ [ride]: "네", [plate]: "12가3456" }))).body;
    await AltSheetRow(HOME).updateOne({}, { [`data.${field.memo._id}`]: "메모" });
    expect((await rows())[0].data[plate]).toBe("12가3456");
    expect((await receipt(guests.edit, path, { data: good({ [ride]: "아니요" }) })).status).toBe(200);
    const [row] = await rows();
    expect(row.data[plate] ?? null).toBeNull();
    expect(row.data[field.memo._id]).toBe("메모");
  });

  test("취소하면 응답이 지워지고 자리가 풀린다. 링크를 끄고 학교가 꺼도 거둘 수 있다", async () => {
    const { form, opened, path } = await submitted();
    await link(guests.removeLink, manager, form);
    await models.School(HOME).updateOne({ _id: world.school._id }, { guestSubmitEnabled: false });
    expect((await receipt(guests.cancel, path)).status).toBe(200);
    expect(await rows()).toEqual([]);
    expect((await receipt(guests.cancel, path)).status).toBe(404);
    await models.School(HOME).updateOne({ _id: world.school._id }, { guestSubmitEnabled: true });
    expect((await submit(await openForm(form), good())).status).toBe(200);
    expect(opened).toBeTruthy();
  });

  test("교사가 활동을 지워도 접수증에서 거둘 수 있다. 답과 활동 내용은 나가지 않는다", async () => {
    const { form, path } = await submitted({ allowResubmit: true });
    await AltForm(HOME).updateOne({ _id: form._id }, { isDraft: true });
    await removeAltForm(HOME, form._id, manager);
    expect(await rows()).toMatchObject([{ isActive: false }]);
    const { status, body } = await receipt(guests.receipt, path);
    expect(status).toBe(200);
    expect(body).toEqual({ closed: true, no: 1, eraseOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect((await receipt(guests.edit, path, { data: good() })).status).toBe(404);
    expect((await receipt(guests.cancel, path)).status).toBe(200);
    expect(await rows()).toEqual([]);
    for (const handler of [guests.receipt, guests.cancel]) expect((await receipt(handler, path)).status).toBe(404);
  });

  test("학교가 기능을 꺼도 접수증은 거둘 수 있게 열린다", async () => {
    const { path } = await submitted();
    await models.School(HOME).updateOne({ _id: world.school._id }, { guestSubmitEnabled: false });
    expect(await receipt(guests.receipt, path)).toMatchObject({ status: 200, body: { closed: true, no: 1 } });
  });
});

describe("지우는 날", () => {
  test("마감한 날부터 달을 세고, 없는 날이면 그 달의 마지막 날이다. 마감이 없으면 낸 날부터 센다", () => {
    expect(addMonths("2026-08-31", 6)).toBe("2027-02-28");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-15");
    const now = new Date("2027-01-01T03:00:00Z");
    const ends = [new Date("2027-01-31T15:00:00Z"), new Date("2027-01-20T15:00:00Z")];
    expect(eraseDay({ ends, keepMonths: 6, now, zone: "Asia/Seoul" })).toEqual({ day: "2027-07-20", at: new Date("2027-07-20T15:00:00Z") });
    expect(eraseDay({ ends: [null, undefined], keepMonths: 6, now, zone: "Asia/Seoul" }).day).toBe("2027-07-01");
  });

  test("기간이 지난 응답만 지우고 자리를 푼다. 계정으로 낸 응답은 건드리지 않는다", async () => {
    const form = await makeForm();
    const opened = await openForm(form);
    await submit(opened, good());
    await submit(opened, good({ [field.day._id]: "23일" }));
    await AltSheetRow(HOME).create({ sheet: form.sheet, form: form._id, board: form.board, _respondent: oid(), data: {} });
    await AltSheetRow(HOME).updateOne({ "_guest.no": 1 }, { "_guest.eraseAt": new Date(Date.now() - 1000) });
    expect(await eraseExpired(HOME)).toBe(1);
    expect((await rows()).map((row) => row._guest?.no ?? "계정").sort()).toEqual([2, "계정"]);
    expect((await submit(opened, good())).status).toBe(200);
  });
});

test("학부모 계정도 받은 링크로 내고 접수증을 열지만, 켜고 끄는 길은 막혀 있다", () => {
  const ask = (method, path) => decideParentApi({ method, path, userId: "p" }).ok;
  expect([ask("GET", "/guests/open/a/b"), ask("POST", "/guests/open/a/b"), ask("PUT", "/guests/receipt/a/b"), ask("DELETE", "/guests/receipt/a/b")]).toEqual([true, true, true, true]);
  expect([ask("GET", "/guests/link/1"), ask("PUT", "/guests/link/1"), ask("DELETE", "/guests/link/1")]).toEqual([false, false, false]);
});
