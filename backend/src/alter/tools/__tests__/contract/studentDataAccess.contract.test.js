/**
 * 학생 정보 조회 권한(메모리 DB, 화면 라우트 그대로).
 * - GET /syllabuses?season&student: 그 학기 사람만, 평가는 누구에게도 내리지 않고 메모는 본인만
 * - 암호화 칸을 뺀 조회는 암호문도 함께 뺀다(모델 넷 공통 규칙은 tests/utils/encryptedProjection.test.js)
 * - GET /registrations, GET /seasons/:id: 그 학교 사람만, 개인 메모는 본인만
 * - 교과목이 빈 수업끼리는 평가를 나누지 않는다
 * - 관리자는 학부모로 등록돼도 학부모 전용 계정이 되지 않는다
 * - 복사한 학기의 권한 예외는 새 학기 등록만 바꾼다
 */
import mongoose from "mongoose";
import { Enrollment, Registration, School, Season, User } from "../../../../models/index.js";
import { router as enrollmentRoutes } from "../../../../routes/enrollments.js";
import { router as registrationRoutes } from "../../../../routes/registrations.js";
import { router as seasonRoutes } from "../../../../routes/seasons.js";
import { router as syllabusRoutes } from "../../../../routes/syllabuses.js";
import { syncParentAccountFlags } from "../../../../services/parentAccounts.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { callScreen } from "./screenRoute.js";
import { OTHER_SEASON_ID, PEOPLE, SCHOOL, SEASON_ID } from "./fixtureSchool.js";
import { STUDENTS, seedContractRoster } from "./fixtureRoster.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(courses.contract.test.js와 같음).
jest.mock("p-queue", () => ({
  __esModule: true,
  default: class PQueue {
    on() {
      return this;
    }
    add(task) {
      return Promise.resolve().then(task);
    }
  },
}));

const academyId = EVAL_ACADEMY;
const oid = () => new mongoose.Types.ObjectId();
const { choi, yoon } = STUDENTS;
const { academyAdmin, schoolManager, teacher, student } = PEOPLE;
const parent = { _id: oid(), userId: "ctparent", userName: "최부모", auth: "member", isParent: true, schools: [{ school: SCHOOL._id, schoolId: SCHOOL.schoolId, schoolAuth: "member" }] };

const get = (router, user, path, query = {}) => callScreen(router, { path, user, academyId, query });

beforeAll(async () => {
  await startEvalMongo();
  await seedContractRoster();
  // 고정 학교는 학교 문서를 만들지 않는다. 학기 만들기가 학교를 읽으므로 여기서 넣는다.
  await School(academyId).create(SCHOOL);
  await User(academyId).create(parent);
  await Enrollment(academyId).updateMany({ student: choi._id }, { $set: { memo: "개인 메모" } });
  await Registration(academyId).updateOne(
    { season: SEASON_ID, user: choi._id },
    { $set: { memos: [{ title: "상담", memo: "비밀" }], permissionEnrollmentV2: true, parents: [{ user: parent._id, userId: parent.userId, userName: parent.userName }] } }
  );
  await Registration(academyId).create({ season: SEASON_ID, school: SCHOOL._id, schoolId: SCHOOL.schoolId, user: parent._id, userId: parent.userId, userName: parent.userName, role: "parent", isActivated: true });
}, 60000);
afterAll(stopEvalMongo);

describe("암호화 칸을 뺀 조회", () => {
  test("평가를 빼면 원문도 암호문도 나오지 않고, 빼지 않으면 그대로 풀린다", async () => {
    const query = { student: choi._id, classTitle: "문학탐구" };
    const without = await Enrollment(academyId).findOne(query).select("-evaluation");
    expect(without.toObject()).not.toHaveProperty("evaluation");
    const lean = await Enrollment(academyId).findOne(query).select("-evaluation").lean();
    expect(lean).not.toHaveProperty("_ct");
    expect(lean).not.toHaveProperty("_ac");
    const full = await Enrollment(academyId).findOne(query).select("-info");
    expect(full.evaluation.점수).toBe(90);
  });

  test("평가를 빼고 읽은 문서를 저장해도 평가는 남는다", async () => {
    const query = { student: choi._id, classTitle: "문학탐구" };
    const doc = await Enrollment(academyId).findOne(query).select("-evaluation");
    doc.isHiddenFromCalendar = true;
    await doc.save();
    const after = await Enrollment(academyId).findOne(query);
    expect(after.evaluation.수행평가).toBe("토론을 이끌었다");
    expect(after.hasEvaluation).toBe(true);
  });
});

describe("GET /syllabuses?season&student", () => {
  const read = (user, target = choi, season = SEASON_ID) =>
    get(syllabusRoutes, user, "/", { season: String(season), student: String(target._id) });
  const expectNoEvaluation = (body) => {
    expect(body.enrollments.length).toBeGreaterThan(0);
    for (const row of body.enrollments) {
      for (const field of ["evaluation", "_ct", "_ac", "info"]) expect(row).not.toHaveProperty(field);
    }
  };

  test("본인: 수업과 수강, 메모까지. 평가는 없다", async () => {
    const out = await read(choi);
    expect(out.status).toBe(200);
    expectNoEvaluation(out.body);
    expect(out.body.enrollments[0].memo).toBe("개인 메모");
    expect(out.body.syllabuses.map((row) => row.classTitle).sort()).toEqual(["관리자개설", "문학탐구"]);
  });

  test.each([["그 학기 교사", teacher], ["같은 학기 학생", student], ["학교 관리자", schoolManager], ["그 학생의 학부모", parent]])(
    "%s: 수업은 보이고 평가와 메모는 없다",
    async (_label, user) => {
      const out = await read(user);
      expect(out.status).toBe(200);
      expectNoEvaluation(out.body);
      for (const row of out.body.enrollments) expect(row).not.toHaveProperty("memo");
    }
  );

  test("다른 학교 사람과 다른 집 학부모는 403", async () => {
    expect((await read(yoon)).status).toBe(403);
    expect((await read(parent, student)).status).toBe(403);
  });

  test("쿼리 연산자는 400", async () => {
    const out = await get(syllabusRoutes, teacher, "/", { season: String(SEASON_ID), student: { $ne: null } });
    expect(out.status).toBe(400);
  });
});

describe("GET /enrollments/evaluation?school&student", () => {
  test("교사는 평가를 그대로 보고 개인 메모는 받지 않는다", async () => {
    const out = await get(enrollmentRoutes, teacher, "/evaluation", { school: String(SCHOOL._id), student: String(choi._id) });
    expect(out.status).toBe(200);
    const row = out.body.enrollments.find((one) => one.classTitle === "문학탐구");
    expect(row.evaluation.점수).toBe(90);
    expect(row).not.toHaveProperty("memo");
  });
});

describe("등록 명단", () => {
  const list = (user, query) => get(registrationRoutes, user, "/", query);
  const season = { season: String(SEASON_ID) };

  test("학교를 정하지 않은 전체 조회는 아카데미 관리자만", async () => {
    expect((await list(teacher, {})).status).toBe(403);
    expect((await list(student, { role: "student" })).status).toBe(403);
    expect((await list(academyAdmin, {})).status).toBe(200);
  });

  test("같은 학교 사람: 명단은 보이고 메모·권한·학부모 연결은 없다", async () => {
    const out = await list(student, season);
    expect(out.status).toBe(200);
    const row = out.body.registrations.find((one) => one.userId === choi.userId);
    expect(row).toMatchObject({ userName: "최학생", grade: "1", group: "1반", teacherName: teacher.userName, userActive: true });
    for (const field of ["memos", "permissionEnrollmentV2", "parents", "formEvaluation"]) expect(row).not.toHaveProperty(field);
  });

  test("학교 관리자는 권한과 학부모 연결을 보지만 개인 메모는 보지 않는다", async () => {
    const out = await list(schoolManager, { ...season, user: String(choi._id) });
    expect(out.body.registrations).toHaveLength(1);
    expect(out.body.registrations[0]).toMatchObject({ permissionEnrollmentV2: true });
    expect(out.body.registrations[0].parents).toHaveLength(1);
    expect(out.body.registrations[0]).not.toHaveProperty("memos");
  });

  test("본인은 자기 메모까지", async () => {
    const out = await list(choi, { user: String(choi._id) });
    expect(out.body.registrations[0].memos[0].memo).toBe("비밀");
  });

  test("다른 학교 사람: 목록 403, 하나는 404, 학기 조회의 명단은 비어 있다", async () => {
    expect((await list(yoon, season)).status).toBe(403);
    const target = await Registration(academyId).findOne({ season: SEASON_ID, user: choi._id });
    expect((await get(registrationRoutes, yoon, `/${target._id}`)).status).toBe(404);
    const one = await get(seasonRoutes, yoon, `/${SEASON_ID}`);
    expect(one.status).toBe(200);
    expect(one.body.registrations).toEqual([]);
    expect((await get(seasonRoutes, yoon, `/${OTHER_SEASON_ID}`)).body.registrations.length).toBeGreaterThan(0);
  });

  test("학부모 전용 계정: 자기 등록과 자녀의 등록만", async () => {
    const names = (rows) => rows.map((row) => row.userName).sort();
    expect(names((await list(parent, season)).body.registrations)).toEqual(["최부모", "최학생"]);
    expect(names((await get(seasonRoutes, parent, `/${SEASON_ID}`)).body.registrations)).toEqual(["최부모", "최학생"]);
  });

  test("쿼리 연산자와 모르는 역할은 400", async () => {
    expect((await list(teacher, { season: { $ne: null } })).status).toBe(400);
    expect((await list(teacher, { ...season, role: "boss" })).status).toBe(400);
  });
});

describe("평가 함께 쓰기", () => {
  const kid = { _id: oid(), userId: "ctkid", userName: "하학생" };
  const make = (classTitle, subject) =>
    Enrollment(academyId).create({
      syllabus: oid(),
      season: SEASON_ID,
      school: SCHOOL._id,
      year: "2026학년도",
      term: "2",
      classTitle,
      subject,
      teachers: [{ _id: teacher._id, userId: teacher.userId, userName: teacher.userName, confirmed: true }],
      student: kid._id,
      studentId: kid.userId,
      studentName: kid.userName,
      evaluation: { 수행평가: `${classTitle} 처음` },
    });
  const valueOf = async (row) => (await Enrollment(academyId).findById(row._id)).evaluation.수행평가;
  const save = (row, value) =>
    callScreen(enrollmentRoutes, { method: "put", path: `/${row._id}/evaluation`, user: teacher, academyId, body: { evaluation: { 수행평가: value } } });

  beforeAll(async () => {
    await Registration(academyId).updateOne({ season: SEASON_ID, user: teacher._id }, { $set: { permissionEvaluationV2: true } });
  });

  test("교과목이 빈 수업끼리는 서로 바꾸지 않는다", async () => {
    const [a, b] = [await make("가", []), await make("나", [])];
    expect((await save(a, "새 값")).status).toBe(200);
    expect(await valueOf(a)).toBe("새 값");
    expect(await valueOf(b)).toBe("나 처음");
  });

  test("같은 교과목은 지금처럼 함께 바뀐다", async () => {
    const [a, b] = [await make("다", ["국어", "문학"]), await make("라", ["국어", "문학"])];
    expect((await save(a, "함께")).status).toBe(200);
    expect(await valueOf(b)).toBe("함께");
  });
});

describe("학부모 등록과 관리자", () => {
  test("학부모 등록만 있는 관리자는 전용 계정이 되지 않고, 멤버는 된다", async () => {
    const mk = (userId, extra) => User(academyId).create({ userId, userName: userId, academyId, schools: [], ...extra });
    const boss = await mk("ctboss", { auth: "admin" });
    const guardian = await mk("ctguard", { auth: "member" });
    for (const user of [boss, guardian]) {
      await Registration(academyId).create({ season: SEASON_ID, school: SCHOOL._id, user: user._id, userId: user.userId, userName: user.userName, role: "parent" });
      await syncParentAccountFlags(academyId, [user._id]);
    }
    expect((await User(academyId).findById(boss._id)).isParent).toBe(false);
    expect((await User(academyId).findById(guardian._id)).isParent).toBe(true);
  });
});

describe("복사한 학기의 권한 예외", () => {
  const FIELD = "permissionEnrollmentV2";
  const regOf = (season, user) => Registration(academyId).findOne({ season, user: user._id });

  test("새 학기 등록을 가리키고, 기본값·삭제가 앞 학기를 건드리지 않는다", async () => {
    const before = await regOf(SEASON_ID, choi);
    await Season(academyId).updateOne(
      { _id: SEASON_ID },
      { $set: { [FIELD]: { teacher: true, student: false, exceptions: [{ registration: String(before._id), role: "student", user: String(choi._id), userId: choi.userId, userName: choi.userName, isAllowed: true }] } } }
    );
    const made = await callScreen(seasonRoutes, {
      method: "post",
      path: "/",
      user: academyAdmin,
      academyId,
      body: { school: String(SCHOOL._id), year: "2027학년도", term: "1", period: { start: "2027-03-02", end: "2027-07-20" }, copyFrom: String(SEASON_ID) },
    });
    expect(made.status).toBe(200);
    const nextId = made.body.season._id;
    const copied = await regOf(nextId, choi);
    const next = await Season(academyId).findById(nextId);
    expect(next[FIELD].exceptions.map((ex) => ex.registration)).toEqual([String(copied._id)]);

    // 이미 복사돼 앞 학기 등록 id가 남은 학기도 사람 기준으로 바르게 돈다.
    next[FIELD].exceptions[0].registration = String(before._id);
    next.markModified(FIELD);
    await next.save();

    const params = { user: academyAdmin, academyId };
    const base = await callScreen(seasonRoutes, { ...params, method: "put", path: `/${nextId}/permission/enrollment`, body: { student: false } });
    expect(base.status).toBe(200);
    expect((await regOf(nextId, choi))[FIELD]).toBe(true);

    const removed = await callScreen(seasonRoutes, { ...params, method: "delete", path: `/${nextId}/permission/enrollment/exceptions`, query: { registration: String(before._id) } });
    expect(removed.status).toBe(200);
    expect(removed.body.season[FIELD].exceptions).toHaveLength(0);
    expect((await regOf(nextId, choi))[FIELD]).toBe(false);
    expect((await regOf(SEASON_ID, choi))[FIELD]).toBe(true);
  });
});
