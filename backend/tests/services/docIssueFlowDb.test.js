/**
 * 문서 발급 흐름을 메모리 Mongo로 본다.
 * - 문서 자료: 학생 본인은 학생에게 열린 기록·평가만, 교사는 권한대로, 발급본은 양식 항목 모두
 * - 신청 → 양식 결재선(담임 고르기 → 교장 지정) → 마지막 승인 때 발급, 발급번호·판·앞 판 바뀜
 * - 반려는 사유 필수, 결재 차례가 아니면 못 누름, 신청자만 결재 전 취소
 */
jest.mock("../../src/utils/webSocket.js", () => ({ getIoChat: () => null, getIoNotification: () => null }));
jest.mock("../../src/services/notifications.js", () => ({
  ...jest.requireActual("../../src/services/notifications.js"),
  sendAutoNotification: jest.fn(async () => []),
}));

import mongoose from "mongoose";
import {
  Archive,
  DocIssue,
  DocIssueCounter,
  DocIssueSetting,
  DocRequest,
  Enrollment,
  Form,
  Notification,
  Registration,
  School,
  Season,
  User,
} from "../../src/models/index.js";
import { assembleDocData, docViewerFacts } from "../../src/services/docData.js";
import { issueDocument, reissueDocument } from "../../src/services/docIssue.js";
import { nextNumbers, setNextSeq } from "../../src/services/docNumber.js";
import { removeSign } from "../../src/services/docSigns.js";
import {
  actOnDocRequest,
  cancelDocRequest,
  isDocRequestParty,
  loadDocApprovalCandidates,
  submitDocRequest,
} from "../../src/services/docRequests.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../src/alter/eval/mongo.js";

const academyId = EVAL_ACADEMY;
const ctx = {};

const person = (user) => ({ _id: user._id, userId: user.userId, userName: user.userName, academyId, auth: user.auth, schools: user.schools });

beforeAll(async () => {
  await startEvalMongo();
  const school = await School(academyId).create({
    schoolId: "docs1",
    schoolName: "발급중",
    formArchive: [
      { label: "인적 사항", dataType: "object", authStudent: "view", authTeacher: "viewStudents", authManager: "viewAndEdit", fields: [{ label: "이름", type: "input" }] },
      { label: "상담", dataType: "array", authStudent: "undefined", authTeacher: "viewAndEditStudents", authManager: "viewAndEdit", fields: [{ label: "내용", type: "input" }] },
    ],
  });
  const other = await School(academyId).create({ schoolId: "doco1", schoolName: "다른중" });
  const season = await Season(academyId).create({
    school: school._id,
    schoolId: "docs1",
    schoolName: "발급중",
    year: "2026학년도",
    term: "1학기",
    subjects: { label: ["교과", "과목"], data: [] },
    formEvaluation: [
      { label: "성취도", type: "input", authOption: "editByTeacherAndStudentCanView" },
      { label: "교사메모", type: "input", authOption: "editByTeacher" },
    ],
  });
  const otherSeason = await Season(academyId).create({ school: other._id, schoolId: "doco1", schoolName: "다른중", year: "2026학년도", term: "1학기" });

  const mk = (userId, extra = {}) => User(academyId).create({ userId, userName: userId, auth: "member", academyId, ...extra });
  const student = await mk("stud", { schools: [{ school: school._id, schoolId: "docs1", schoolAuth: "member" }] });
  const homeroom = await mk("homeroom", { schools: [{ school: school._id, schoolId: "docs1", schoolAuth: "member" }] });
  const boss = await mk("boss", { schools: [{ school: school._id, schoolId: "docs1", schoolAuth: "manager" }] });
  const outsider = await mk("outsider", { schools: [{ school: other._id, schoolId: "doco1", schoolAuth: "member" }] });

  const reg = (user, s, role, extra = {}) =>
    Registration(academyId).create({ season: s._id, school: s.school, schoolId: s.schoolId, schoolName: s.schoolName, year: s.year, term: s.term, user: user._id, userId: user.userId, userName: user.userName, role, isActivated: true, ...extra });
  const studentReg = await reg(student, season, "student", { grade: "2" });
  await reg(homeroom, season, "teacher");
  await reg(outsider, otherSeason, "teacher");

  await Archive(academyId).create({ user: student._id, school: school._id, schoolId: "docs1", data: { "인적 사항": { 이름: "가나" }, 상담: [{ 내용: "비밀 상담" }] } });
  await Enrollment(academyId).create({ syllabus: new mongoose.Types.ObjectId(), season: season._id, school: school._id, year: "2026학년도", term: "1학기", subject: ["국어", "문학"], point: 2, student: student._id, studentGrade: "2", evaluation: { 성취도: "A", 교사메모: "교사만" } });

  const form = await Form(academyId).create({
    type: "print",
    title: "성적증명서",
    data: [],
    issue: {
      view: "both",
      request: true,
      direct: true,
      approvalLine: {
        steps: [
          { order: 0, label: "담임", mode: "pick" },
          { order: 1, label: "교장", mode: "fixed", approver: { user: boss._id, userId: "boss", userName: "boss" } },
        ],
        circulation: { mode: "off", users: [] },
      },
    },
  });
  Object.assign(ctx, { school, season, student, homeroom, boss, outsider, studentReg: studentReg.toObject(), form: form.toObject() });
}, 60000);
afterAll(stopEvalMongo);

const evalRow = (dbData) => dbData["docs1"].evaluation[0];

describe("문서 자료", () => {
  test("학생 본인: 학생에게 열린 기록·평가만", async () => {
    const facts = await docViewerFacts(academyId, person(ctx.student), ctx.studentReg);
    expect(facts).toMatchObject({ self: true, teacher: false, manager: false });
    const { dbData } = await assembleDocData(academyId, ctx.studentReg, { kind: "viewer", facts });
    expect(Object.keys(dbData["docs1"].archive)).toEqual(["인적 사항"]);
    expect(evalRow(dbData)).toMatchObject({ 교과: "국어", "1학기/성취도": "A", "1학기/단위수": 2 });
    expect(evalRow(dbData)).not.toHaveProperty("1학기/교사메모");
    expect(dbData["docs1"].formArchive.map((i) => i.label)).toEqual(["인적 사항", "상담"]);
  });

  test("그 학기 교사: 권한대로 모두, 다른 학교 교사는 자리 없음", async () => {
    const facts = await docViewerFacts(academyId, person(ctx.homeroom), ctx.studentReg);
    const { dbData } = await assembleDocData(academyId, ctx.studentReg, { kind: "viewer", facts });
    expect(Object.keys(dbData["docs1"].archive).sort()).toEqual(["상담", "인적 사항"]);
    expect(evalRow(dbData)["1학기/교사메모"]).toBe("교사만");
    expect(await docViewerFacts(academyId, person(ctx.outsider), ctx.studentReg)).toBeNull();
  });

  test("발급본 범위(양식 기준)는 양식 항목 모두", async () => {
    const { dbData } = await assembleDocData(academyId, ctx.studentReg, { kind: "form" });
    expect(Object.keys(dbData["docs1"].archive).sort()).toEqual(["상담", "인적 사항"]);
    expect(evalRow(dbData)["1학기/교사메모"]).toBe("교사만");
  });
});

describe("신청과 결재선", () => {
  const submit = (user = ctx.student, approver = "homeroom") =>
    submitDocRequest({
      academyId,
      form: ctx.form,
      studentReg: ctx.studentReg,
      user: person(user),
      role: "student",
      purpose: "대학 제출",
      approval: { steps: [{ mode: "pick", approver: { userId: approver } }, { mode: "fixed" }] },
    });

  test("결재 후보는 그 학교 교사·관리자", async () => {
    const ids = [...(await loadDocApprovalCandidates(academyId, ctx.school._id)).keys()].sort();
    expect(ids).toEqual(["boss", "homeroom"]);
    const bad = await submit(ctx.student, "outsider");
    expect(bad).toMatchObject({ ok: false, status: 400 });
  });

  test("담임 승인 → 교장 승인 → 발급, 차례가 아니면 못 누른다", async () => {
    const { ok, request } = await submit();
    expect(ok).toBe(true);
    expect(request.approval.currentApproverUserId).toBe("homeroom");
    const inputs = { academyId, form: ctx.form, studentReg: ctx.studentReg };

    const early = await actOnDocRequest({ ...inputs, request: request.toObject(), user: person(ctx.boss), status: "approved" });
    expect(early).toMatchObject({ ok: false, status: 403 });

    const first = await actOnDocRequest({ ...inputs, request: request.toObject(), user: person(ctx.homeroom), status: "approved" });
    expect(first.ok).toBe(true);
    expect(first.request.approval.currentApproverUserId).toBe("boss");

    const again = await actOnDocRequest({ ...inputs, request: request.toObject(), user: person(ctx.homeroom), status: "approved" });
    expect(again.ok).toBe(false);

    const last = await actOnDocRequest({ ...inputs, request: first.request.toObject(), user: person(ctx.boss), status: "approved" });
    expect(last.ok).toBe(true);
    expect(last.issue).toBeTruthy();
    const stored = await DocRequest(academyId).findById(request._id).lean();
    expect(stored.status).toBe("issued");

    const issue = await DocIssue(academyId).findById(stored.issue);
    expect(issue.no).toMatch(/^\d{4}-0001$/);
    expect(issue.render.dbData["docs1"].issue).toMatchObject({ no: issue.no, date: expect.stringMatching(/^\d{4}년 \d+월 \d+일$/), sign: {} });
    expect(issue.edition).toBe(1);
    expect(issue.from.kind).toBe("request");
    expect(issue.render.dbData["docs1"].issueId).toBe(String(issue._id));
    expect(issue.render.dbData["docs1"].archiveId).toBeUndefined();
    expect(issue.render.dbData["docs1"].evaluation[0]["1학기/교사메모"]).toBe("교사만");
  });

  test("바로 발급은 새 판, 앞 판은 replaced", async () => {
    const next = await issueDocument({ academyId, form: ctx.form, studentReg: ctx.studentReg, issuedBy: person(ctx.boss), from: { kind: "direct" }, filled: { c1: "메모" } });
    expect(next.edition).toBe(2);
    expect(next.no).toMatch(/-0002$/);
    expect(next.render.filled).toEqual({ c1: "메모" });
    const all = await DocIssue(academyId).find({ form: ctx.form._id }).select("-_ct -_ac").sort({ edition: 1 }).lean();
    expect(all.map((i) => i.status)).toEqual(["replaced", "issued"]);
  });

  test("다시 발급한 새 판에는 앞 판에 손으로 쓴 값이 남는다", async () => {
    const before = await DocIssue(academyId).findOne({ form: ctx.form._id, status: "issued" });
    const next = await reissueDocument({ issue: before, academyId, form: ctx.form, studentReg: ctx.studentReg, issuedBy: person(ctx.boss) });
    expect(next.edition).toBe(before.edition + 1);
    expect(next.render.filled).toEqual({ c1: "메모" });
  });

  test("반려는 사유가 있어야 한다", async () => {
    const { request } = await submit();
    const inputs = { academyId, form: ctx.form, studentReg: ctx.studentReg, request: request.toObject(), user: person(ctx.homeroom) };
    expect(await actOnDocRequest({ ...inputs, status: "rejected" })).toMatchObject({ ok: false, status: 400 });
    const done = await actOnDocRequest({ ...inputs, status: "rejected", reason: "용도 확인 필요" });
    expect(done.ok).toBe(true);
    expect(done.request.status).toBe("rejected");
  });

  test("결재하면 그 결재자의 읽지 않은 요청 알림을 거둔다(#2368)", async () => {
    const { request } = await submit();
    const notice = (user) =>
      Notification(academyId).create({ type: "received", user: user._id, userId: user.userId, userName: user.userName, title: "t", notificationType: "altFormApprovalRequest", relatedEntity: { type: "docRequest", id: request._id }, checked: false });
    const [mine, next] = [await notice(ctx.homeroom), await notice(ctx.boss)];
    const done = await actOnDocRequest({ academyId, form: ctx.form, studentReg: ctx.studentReg, request: request.toObject(), user: person(ctx.homeroom), status: "approved" });
    expect(done.ok).toBe(true);
    expect(await Notification(academyId).countDocuments({ _id: mine._id })).toBe(0);
    expect(await Notification(academyId).countDocuments({ _id: next._id })).toBe(1); // 다음 결재자의 알림은 그대로
  });

  test("신청자만 결재 시작 전에 취소한다", async () => {
    const { request } = await submit();
    const notice = (user, over = {}) =>
      Notification(academyId).create({ type: "received", user: user._id, userId: user.userId, userName: user.userName, title: "t", notificationType: "altFormApprovalRequest", relatedEntity: { type: "docRequest", id: request._id }, checked: false, ...over });
    const [asked, read, other] = [
      await notice(ctx.homeroom),
      await notice(ctx.homeroom, { checked: true }),
      await notice(ctx.homeroom, { relatedEntity: { type: "docRequest", id: new mongoose.Types.ObjectId() } }),
    ];
    expect(await cancelDocRequest({ academyId, request: request.toObject(), user: person(ctx.homeroom) })).toMatchObject({ ok: false, status: 403 });
    expect(await Notification(academyId).countDocuments({ _id: asked._id })).toBe(1);
    const done = await cancelDocRequest({ academyId, request: request.toObject(), user: person(ctx.student) });
    expect(done.ok).toBe(true);
    expect(done.request.status).toBe("cancelled");
    // 읽지 않은 그 신청의 요청 알림만 거둔다(#2368)
    const left = await Notification(academyId).find({ _id: { $in: [asked._id, read._id, other._id] } }).select("_id").lean();
    expect(left.map((n) => String(n._id)).sort()).toEqual([String(read._id), String(other._id)].sort());
  });

  test("신청의 당사자만 그 신청을 읽는다", async () => {
    const { request } = await submit();
    const plain = request.toObject();
    for (const user of [ctx.student, ctx.homeroom, ctx.boss]) expect(isDocRequestParty(plain, person(user))).toBe(true);
    expect(isDocRequestParty(plain, person(ctx.outsider))).toBe(false);
  });
});

describe("학교 문서번호 규칙과 서명", () => {
  const RULE = { format: "{year}-{no}", digits: 0, startMonth: 1 };
  const signCell = { id: "s1", type: "data", dataText: ["학교장", { tag: "DATA", location: "docs1//issue//sign//직인" }] };
  const issueOf = (form, extra = {}) =>
    issueDocument({ academyId, form, studentReg: ctx.studentReg, issuedBy: person(ctx.boss), from: { kind: "direct" }, copy: jest.fn(async () => {}), ...extra });
  const year = () => new Date(Date.now() + 9 * 3600000).getUTCFullYear();

  test("종이로 매기던 번호 뒤부터 0 없이 이어지고, 앞에 발급한 번호는 그대로다", async () => {
    await DocIssueSetting(academyId).create({ school: ctx.school._id, number: RULE });
    expect(await setNextSeq({ academyId, schoolId: ctx.school._id, rule: RULE, next: 206 })).toEqual({ ok: true });
    expect((await nextNumbers(academyId, ctx.school._id, RULE))[1]).toEqual({ year: year(), seq: 206 });
    const before = await DocIssue(academyId).find().select("no").lean();
    const issue = await issueOf(ctx.form);
    expect(issue.no).toBe(`${year()}-206`);
    const after = await DocIssue(academyId).find({ _id: { $in: before.map((one) => one._id) } }).select("no").lean();
    expect(after.map((one) => one.no).sort()).toEqual(before.map((one) => one.no).sort());
  });

  test("이미 쓴 번호는 다음 번호로 정할 수 없고, 뒤에 있는 쓴 번호는 건너뛴다", async () => {
    expect(await setNextSeq({ academyId, schoolId: ctx.school._id, rule: RULE, next: 206 })).toMatchObject({ ok: false, status: 409 });
    expect(await setNextSeq({ academyId, schoolId: ctx.school._id, rule: RULE, next: 0 })).toMatchObject({ ok: false, status: 400 });
    await setNextSeq({ academyId, schoolId: ctx.school._id, rule: RULE, next: 205 });
    expect((await issueOf(ctx.form)).no).toBe(`${year()}-205`);
    expect((await issueOf(ctx.form)).no).toBe(`${year()}-207`);
  });

  test("서명 자리가 있는데 서명이 없으면 발급도 마지막 승인도 멈추고, 번호를 쓰지 않는다", async () => {
    const form = { ...ctx.form, data: [{ id: "b", type: "table", data: { columns: [1], table: [[signCell]] } }] };
    const seqBefore = await DocIssueCounter(academyId).find().select("seq").lean();
    await expect(issueOf(form)).rejects.toMatchObject({ code: "DOC_SIGN_MISSING", status: 409 });

    const { request } = await submitDocRequest({
      academyId, form, studentReg: ctx.studentReg, user: person(ctx.student), role: "student",
      approval: { steps: [{ mode: "pick", approver: { userId: "homeroom" } }, { mode: "fixed" }] },
    });
    const inputs = { academyId, form, studentReg: ctx.studentReg };
    const first = await actOnDocRequest({ ...inputs, request: request.toObject(), user: person(ctx.homeroom), status: "approved" });
    const last = await actOnDocRequest({ ...inputs, request: first.request.toObject(), user: person(ctx.boss), status: "approved" });
    expect(last).toMatchObject({ ok: false, status: 409, code: "DOC_SIGN_MISSING" });
    expect((await DocRequest(academyId).findById(request._id).lean()).status).toBe("pending");
    expect(await DocIssueCounter(academyId).find().select("seq").lean()).toEqual(seqBefore);
  });

  test("서명은 발급본 사본으로 남고, 양식이 쓰는 서명은 지울 수 없다", async () => {
    const data = [{ id: "b", type: "table", data: { columns: [1], table: [[signCell]] } }];
    const form = (await Form(academyId).create({ type: "print", title: "재학증명서", data, issue: { direct: true } })).toObject();
    await DocIssueSetting(academyId).updateOne({ school: ctx.school._id }, { $push: { signs: { label: "직인", key: `${academyId}/docsign/x/a.png`, height: 27 } } });
    const copy = jest.fn(async () => {});
    const issue = await issueOf(form, { copy });
    const key = `${academyId}/docissue/${issue._id}/sign0.png`;
    expect(copy).toHaveBeenCalledWith(`${academyId}/docsign/x/a.png`, key);
    const stored = await DocIssue(academyId).findById(issue._id);
    expect(stored.render.dbData["docs1"].issue.sign["직인"]).toEqual({ key, originalName: "직인", height: 27 });
    expect(stored.files.map((file) => file.key)).toContain(key);
    expect(await removeSign({ academyId, school: ctx.school, label: "직인" })).toMatchObject({ ok: false, status: 409, code: "DOC_SIGN_IN_USE" });
  });
});
