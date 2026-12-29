/**
 * 계약 시험: get_season_setup은 학교 관리 「학기」 탭과 같은 학기·수를 본다(모델 없음, 메모리 DB).
 * 화면(frontend pages/admin/schools/tab/seasons/Season.tsx와 tab/*)은
 * - 학기 목록: GET /seasons?school=
 * - 학기 하나: GET /seasons/:id 의 season(기간·교과목·강의실·평가 항목·활성)과 registrations(교사·학생, 학년·반)
 * - 개설 수업: 수업 전체 목록 GET /syllabuses?season= (승인 완료 = 교사 모두 승인)
 * 을 읽는다. 도구의 counts·season·seasons가 이 값들과 같아야 한다. 학기 설정은 학교 관리자만 읽는다.
 */
import { Registration, Season } from "../../../../models/index.js";
import { router as seasonRoutes } from "../../../../routes/seasons.js";
import { router as syllabusRoutes } from "../../../../routes/syllabuses.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PAST_SEASON_ID, PEOPLE, SCHOOL, SEASON_ID, toolCtx } from "./fixtureSchool.js";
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

const tool = contractTool("get_season_setup");

const MANAGERS = ["academyAdmin", "schoolManager"];
const blank = (value) => !String(value || "").trim();
const labelOf = (season) => `${String(season.year || "").trim()} ${String(season.term || "").trim()}`.trim();

/** 학기 목록: 「이름|활성 여부」. */
const screenSeasonList = async (user) => {
  const out = await callScreen(seasonRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { school: String(SCHOOL._id) } });
  expect(out.status).toBe(200);
  return out.body.seasons.map((season) => `${labelOf(season)}|${season.isActivated ? "활성" : "비활성"}`).sort();
};

const toolSeasonList = (out) =>
  (out.seasons || [])
    .map((line) => {
      const match = String(line).match(/^(.*)\((활성|비활성)/);
      return match ? `${match[1]}|${match[2]}` : String(line);
    })
    .sort();

/** 학기 하나를 화면 값으로 센다. */
const screenSeason = async (user, seasonId) => {
  const one = await callScreen(seasonRoutes, { path: `/${seasonId}`, user, academyId: EVAL_ACADEMY });
  expect(one.status).toBe(200);
  const list = await callScreen(syllabusRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { season: String(seasonId) } });
  expect(list.status).toBe(200);
  const { season, registrations } = one.body;
  const students = registrations.filter((row) => row.role === "student");
  const courses = list.body.syllabuses || [];
  const classrooms = (season.classrooms || []).filter((room) => !blank(room));
  return {
    season: { label: labelOf(season), activated: Boolean(season.isActivated), start: season.period?.start || "", end: season.period?.end || "" },
    counts: {
      subjects: (season.subjects?.data || []).length,
      classrooms: classrooms.length,
      teachers: registrations.filter((row) => row.role === "teacher").length,
      students: students.length,
      studentsWithoutGrade: students.filter((row) => blank(row.grade)).length,
      studentsWithoutGroup: students.filter((row) => blank(row.group)).length,
      evaluationItems: (season.formEvaluation || []).length,
      courses: courses.length,
      approvedCourses: courses.filter((row) => (row.teachers || []).length && row.teachers.every((one) => one.confirmed)).length,
    },
    classrooms,
    subjects: (season.subjects?.data || []).map((row) => row.join(" / ")),
  };
};

const toolSeason = (out) => ({
  season: { label: out.season?.label, activated: out.season?.activated, start: out.season?.start, end: out.season?.end },
  counts: out.counts,
  classrooms: out.classrooms,
  subjects: out.subjects,
});

beforeAll(async () => {
  await startEvalMongo();
  await seedContractRoster();
  // 이 학기에 기간·교과목을 넣고, 한 학생은 반을 비운다. 지난 학기는 기간·교과목이 빈 채로 둔다.
  await Season(EVAL_ACADEMY).updateOne(
    { _id: SEASON_ID },
    {
      $set: {
        period: { start: "2026-08-24", end: "2027-02-12" },
        subjects: { label: ["교과", "과목"], data: [["국어", "문학"], ["과학", "실험"]] },
      },
    }
  );
  await Registration(EVAL_ACADEMY).updateOne({ season: SEASON_ID, user: STUDENTS.han._id }, { $unset: { group: "" } });
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(MANAGERS)("get_season_setup ↔ 학교 관리 학기 탭 (%s)", (person) => {
  test("저장된 학기 목록(이름·활성)이 화면과 같다", async () => {
    const out = await tool.execute(toolCtx(person), {});
    expect(toolSeasonList(out)).toEqual(await screenSeasonList(PEOPLE[person]));
  });

  test("지금 학기의 기간·교과목·강의실·등록·평가 항목·개설 수업 수가 화면과 같다", async () => {
    const out = await tool.execute(toolCtx(person), {});
    expect(toolSeason(out)).toEqual(await screenSeason(PEOPLE[person], SEASON_ID));
  });

  test("학기 이름으로 고른 지난 학기도 화면과 같다", async () => {
    const out = await tool.execute(toolCtx(person), { semester: "2026학년도 1" });
    expect(toolSeason(out)).toEqual(await screenSeason(PEOPLE[person], PAST_SEASON_ID));
  });
});

describe("학기 설정은 학교 관리자만 읽는다", () => {
  test.each(["teacher", "otherTeacher", "student"])("%s가 부르면 읽지 않았다고 알린다", async (person) => {
    const out = await tool.execute(toolCtx(person), {});
    expect(out.counts).toBeUndefined();
    expect(String(out.summary)).toContain("학교 관리자만");
  });
});
