/**
 * 문서 발급 흐름을 메모리 Mongo로 본다.
 * - 문서 자료: 학생 본인은 학생에게 열린 기록·평가만, 교사는 권한대로, 발급본은 양식 항목 모두
 * - 신청 → 양식 결재선(담임 고르기 → 교장 지정) → 마지막 승인 때 발급, 발급번호·판·앞 판 바뀜
 * - 반려는 사유 필수, 결재 차례가 아니면 못 누름, 신청자만 결재 전 취소
 */
jest.mock("../../src/services/notifications.js", () => ({
  sendAutoNotification: jest.fn(async () => []),
}));

import mongoose from "mongoose";
import {
  Archive,
  DocIssue,
  DocRequest,
  Enrollment,
  Form,
  Registration,
  School,
  Season,
  User,
} from "../../src/models/index.js";
import { assembleDocData, docViewerFacts } from "../../src/services/docData.js";
import { issueDocument } from "../../src/services/docIssue.js";
import {
  actOnDocRequest,
  cancelDocRequest,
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

  test("반려는 사유가 있어야 한다", async () => {
    const { request } = await submit();
    const inputs = { academyId, form: ctx.form, studentReg: ctx.studentReg, request: request.toObject(), user: person(ctx.homeroom) };
    expect(await actOnDocRequest({ ...inputs, status: "rejected" })).toMatchObject({ ok: false, status: 400 });
    const done = await actOnDocRequest({ ...inputs, status: "rejected", reason: "용도 확인 필요" });
    expect(done.ok).toBe(true);
    expect(done.request.status).toBe("rejected");
  });

  test("신청자만 결재 시작 전에 취소한다", async () => {
    const { request } = await submit();
    expect(await cancelDocRequest({ academyId, request: request.toObject(), user: person(ctx.homeroom) })).toMatchObject({ ok: false, status: 403 });
    const done = await cancelDocRequest({ academyId, request: request.toObject(), user: person(ctx.student) });
    expect(done.ok).toBe(true);
    expect(done.request.status).toBe("cancelled");
  });
});
