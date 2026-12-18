/**
 * 계약 시험: get_my_students는 화면이 보여 주는 「내 학생」과 같은 학생·관계·학년·반을 본다(모델 없음, 메모리 DB).
 * 화면에서 내 학생은 두 곳에서 온다.
 * - 담임·부담임: 학기(GET /seasons/:id)의 등록 중 teacher·subTeacher가 나인 학생(frontend pages/archive/Pid.tsx 「담당 학생」)
 * - 수업: 담당 탭(GET /syllabuses?season&teacher=나)의 수업마다 수강 명부(GET /enrollments?syllabus=)
 * 이름·학년·반은 그 학기 등록에서, 등록이 없는 수강생은 수강 기록의 이름·학년에서 읽는다(도구와 같은 규칙).
 * 비교 키는 「학생 이름|관계」 짝(관계는 담임·부담임·수업 이름). 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as enrollmentRoutes } from "../../../../routes/enrollments.js";
import { router as seasonRoutes } from "../../../../routes/seasons.js";
import { router as syllabusRoutes } from "../../../../routes/syllabuses.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SEASON_ID, toolCtx } from "./fixtureSchool.js";
import { seedContractRoster } from "./fixtureRoster.js";
import { gapsFor } from "./knownGaps.js";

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

const tool = contractTool("get_my_students");

const place = (row = {}) => `${row.grade || ""}/${row.group || ""}`;

/** 화면이 보여 주는 내 학생. pairs: 「이름|관계」, places: 이름 → 「학년/반」. */
const screenStudents = async (person) => {
  const user = PEOPLE[person];
  const me = String(user._id);
  const season = await callScreen(seasonRoutes, { path: `/${SEASON_ID}`, user, academyId: EVAL_ACADEMY });
  expect(season.status).toBe(200);
  const regs = (season.body.registrations || []).filter((row) => row.role === "student");
  const profile = new Map(regs.map((row) => [String(row.user), { name: row.userName, grade: row.grade, group: row.group }]));
  const pairs = new Set();
  const places = new Map();
  const add = (id, fallback, relation) => {
    const who = profile.get(String(id)) || fallback;
    pairs.add(`${who.name}|${relation}`);
    places.set(who.name, place(who));
  };
  for (const row of regs) {
    if (String(row.teacher) === me) add(row.user, null, "담임");
    else if (String(row.subTeacher) === me) add(row.user, null, "부담임");
  }
  const courses = await callScreen(syllabusRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { season: String(SEASON_ID), teacher: me } });
  expect(courses.status).toBe(200);
  for (const course of courses.body.syllabuses || []) {
    const roster = await callScreen(enrollmentRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { syllabus: String(course._id) } });
    expect(roster.status).toBe(200);
    for (const row of roster.body.enrollments || []) add(row.student, { name: row.studentName, grade: row.studentGrade }, course.classTitle);
  }
  return { pairs: [...pairs].sort(), places: Object.fromEntries([...places].sort()) };
};

const toolStudents = (out) => ({
  pairs: (out.students || []).flatMap((row) => (row.relations || []).map((relation) => `${row.name}|${relation}`)).sort(),
  places: Object.fromEntries((out.students || []).map((row) => [row.name, place(row)]).sort()),
});

beforeAll(async () => {
  await startEvalMongo();
  await seedContractRoster();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(["teacher", "otherTeacher", "academyAdmin", "schoolManager"])("get_my_students ↔ 내 학생 화면 (%s)", (person) => {
  let toolOut;
  let mine;
  let screen;

  beforeAll(async () => {
    toolOut = await tool.execute(toolCtx(person), {});
    mine = toolStudents(toolOut);
    screen = await screenStudents(person);
  });

  test("학생과 관계(담임·부담임·수업)가 화면과 같다(알려진 차이만 허용)", () => {
    const gaps = gapsFor("get_my_students", person);
    expect(mine.pairs).toEqual([...new Set([...screen.pairs, ...gaps])].sort());
  });

  test("학년·반이 화면과 같다", () => {
    for (const [name, where] of Object.entries(screen.places)) expect([name, mine.places[name]]).toEqual([name, where]);
  });

  test("명단이 잘리지 않았고 total이 학생 수와 같다", () => {
    expect(toolOut.truncated).toBeUndefined();
    expect(toolOut.total ?? 0).toBe((toolOut.students || []).length);
  });

  test("다른 학교 학생과 지난 학기 수업은 어느 쪽에도 없다", () => {
    for (const pairs of [mine.pairs, screen.pairs]) {
      expect(pairs.filter((pair) => pair.startsWith("윤학생|"))).toEqual([]);
      expect(pairs.filter((pair) => pair.endsWith("|지난학기") || pair.endsWith("|옆학교수업"))).toEqual([]);
    }
  });
});

describe("알려진 차이 목록이 지금 동작과 맞다", () => {
  test("한학생|옛수업: 도구는 김교사의 학생으로 보고, 담당 탭에는 옛수업이 없다", async () => {
    const out = toolStudents(await tool.execute(toolCtx("teacher"), {}));
    const screen = await screenStudents("teacher");
    expect(out.pairs).toContain("한학생|옛수업");
    expect(screen.pairs).not.toContain("한학생|옛수업");
  });
});

describe("학생은 이 도구로 명단을 읽지 못한다", () => {
  test("학생(박학생)이 부르면 빈 명단과 권한 안내", async () => {
    const out = await tool.execute(toolCtx("student"), {});
    expect(out.students || []).toEqual([]);
    expect(String(out.summary)).toContain("권한");
  });
});
