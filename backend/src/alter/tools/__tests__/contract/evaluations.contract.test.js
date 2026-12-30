/**
 * 계약 시험: get_course_evaluations는 평가 화면과 같은 수업·학생·입력 수를 본다(모델 없음, 메모리 DB).
 * 화면은 두 곳이다.
 * - 담당 수업 요약(frontend pages/courses/tab/Mentoring/List.tsx, utils/computeCourseSummaries.ts
 *   aggregateMentoringEvaluationCounts): 담당 탭(GET /syllabuses?season&teacher=나)의 수업마다
 *   GET /enrollments/evaluation?syllabus= 를 읽어, 학기 평가 양식(GET /seasons/:id formEvaluation)의 항목별로
 *   값이 있는(value?.toString().trim()) 학생 수를 모두 더한다. 도구를 수업 이름 없이 부른 결과(수업별 items)를 더하면 이와 같아야 한다.
 *   담당 수업이 없는 학교 관리자에게는 학교 전체 수업을 보이므로 한 수업의 평가 표들을 더한 것과 견준다(schoolSummary).
 * - 한 수업의 평가 표: GET /enrollments/evaluation?syllabus= 는 그 수업 교사와 학교 관리자만 연다(그 밖에는 403).
 *   도구를 그 수업 이름으로 부르면 같은 사람에게만 열리고, 학생마다 빈 항목이 화면 값과 같아야 한다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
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

const tool = contractTool("get_course_evaluations");

const PERSONAS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];
/** 이 학기·이 학교 수업. 지난학기·옆학교수업은 다른 학기라 뺀다. */
const COURSES = ["문학탐구", "공동수업", "과학실험", "관리자개설", "옛수업"];

/** 화면이 값이 있다고 세는 규칙(aggregateMentoringEvaluationCounts와 같음). */
const screenFilled = (value) => Boolean(value?.toString().trim());

const screenForm = async (user) => {
  const season = await callScreen(seasonRoutes, { path: `/${SEASON_ID}`, user, academyId: EVAL_ACADEMY });
  expect(season.status).toBe(200);
  return (season.body.season.formEvaluation || []).map((item) => item.label);
};

const screenEvaluations = (user, syllabusId) =>
  callScreen(enrollmentRoutes, { path: "/evaluation", user, academyId: EVAL_ACADEMY, query: { syllabus: String(syllabusId) } });

/** 항목 → 「입력 수/전체」. */
const countsOf = (labels, enrollments) =>
  Object.fromEntries(labels.map((label) => [label, `${enrollments.filter((row) => screenFilled(row.evaluation?.[label])).length}/${enrollments.length}`]));

/** 담당 수업 요약: 담당 탭 수업 전체를 더한 항목별 입력 수. 담당 수업이 없으면 화면은 요약을 보이지 않는다({}). */
const screenSummary = async (person) => {
  const user = PEOPLE[person];
  const labels = await screenForm(user);
  const courses = await callScreen(syllabusRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { season: String(SEASON_ID), teacher: String(user._id) } });
  expect(courses.status).toBe(200);
  const list = courses.body.syllabuses || [];
  if (!list.length) return { titles: [], counts: {} };
  const enrollments = [];
  for (const course of list) {
    const out = await screenEvaluations(user, course._id);
    expect(out.status).toBe(200);
    enrollments.push(...out.body.enrollments);
  }
  return { titles: list.map((course) => course.classTitle).sort(), counts: countsOf(labels, enrollments) };
};

/**
 * 담당 수업이 없는 학교 관리자: 담당 화면은 비지만 도구는 학교 수업 가운데 수강생이 있는 것을 모두 보인다(2026-12-30 피클 101묶음).
 * 그 수업들은 이 사람에게 평가 표가 열리는 수업이어야 하고, 입력 수도 그 표를 더한 것과 같아야 한다.
 */
const schoolSummary = async (person) => {
  const user = PEOPLE[person];
  const labels = await screenForm(user);
  const titles = [];
  const enrollments = [];
  for (const title of COURSES) {
    const out = await screenEvaluations(user, courses[title]._id);
    expect(out.status).toBe(200);
    if (!out.body.enrollments.length) continue;
    titles.push(title);
    enrollments.push(...out.body.enrollments);
  }
  return { titles: titles.sort(), counts: countsOf(labels, enrollments) };
};
const MANAGERS = ["academyAdmin", "schoolManager"];

const toolSummary = (out) => {
  const sums = {};
  for (const course of out.courses || []) {
    for (const item of course.items || []) {
      const prev = sums[item.label] || [0, 0];
      sums[item.label] = [prev[0] + item.filled, prev[1] + item.filled + item.left];
    }
  }
  return {
    titles: (out.courses || []).map((course) => course.classTitle).sort(),
    counts: Object.fromEntries(Object.entries(sums).map(([label, [filled, total]]) => [label, `${filled}/${total}`])),
  };
};

const without = (record, keys) => Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)));

let courses;

beforeAll(async () => {
  await startEvalMongo();
  ({ courses } = await seedContractRoster());
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(PERSONAS)("get_course_evaluations ↔ 담당 수업 평가 요약 (%s)", (person) => {
  test("수업과 항목별 입력 수가 화면 요약과 같다(알려진 차이만 허용)", async () => {
    const mine = toolSummary(await tool.execute(toolCtx(person), {}));
    const own = await screenSummary(person);
    const screen = !own.titles.length && MANAGERS.includes(person) ? await schoolSummary(person) : own;
    expect(mine.titles).toEqual(screen.titles);
    expect(mine.counts).toEqual(without(screen.counts, gapsFor("get_course_evaluations", person, "screen")));
  });
});

describe.each(PERSONAS.flatMap((person) => COURSES.map((title) => [person, title])))("get_course_evaluations ↔ 한 수업 평가 표 (%s, %s)", (person, title) => {
  let toolOut;
  let screen;

  beforeAll(async () => {
    toolOut = await tool.execute(toolCtx(person), { course: title });
    screen = await screenEvaluations(PEOPLE[person], courses[title]._id);
  });

  test("화면이 여는 사람에게만 도구도 그 수업 평가를 연다", () => {
    expect([200, 403]).toContain(screen.status);
    const opened = (toolOut.courses || []).map((course) => course.classTitle);
    expect(opened).toEqual(screen.status === 200 ? [title] : []);
    if (screen.status === 403) expect(toolOut.students || []).toEqual([]);
  });

  test("학생마다 빈 항목과 항목별 입력 수가 화면 값과 같다(알려진 차이만 허용)", async () => {
    if (screen.status !== 200) return;
    const hidden = gapsFor("get_course_evaluations", person, "screen");
    const labels = (await screenForm(PEOPLE[person])).filter((label) => !hidden.includes(label));
    const rows = screen.body.enrollments;
    const screenEmpty = rows.flatMap((row) => labels.filter((label) => !screenFilled(row.evaluation?.[label])).map((label) => `${row.studentName}|${label}`)).sort();
    const toolEmpty = (toolOut.students || [])
      .flatMap((row) => [...(row.missing || []), ...(row.studentMissing || [])].map((label) => `${row.name}|${label}`))
      .sort();
    expect(toolEmpty).toEqual(screenEmpty);
    expect(toolSummary(toolOut).counts).toEqual(countsOf(labels, rows));
  });
});

describe("알려진 차이 목록이 지금 동작과 맞다", () => {
  test("관리자메모: 화면 요약은 세고, 도구는 교사에게 숨긴 항목이라 보이지 않는다", async () => {
    const mine = toolSummary(await tool.execute(toolCtx("teacher"), {}));
    const screen = await screenSummary("teacher");
    expect(Object.keys(screen.counts)).toContain("관리자메모");
    expect(Object.keys(mine.counts)).not.toContain("관리자메모");
  });
});

describe("학생은 이 도구로 평가 현황을 읽지 못한다", () => {
  test("학생(박학생)이 부르면 빈 결과와 권한 안내", async () => {
    const out = await tool.execute(toolCtx("student"), {});
    expect(out.courses || []).toEqual([]);
    expect(String(out.summary)).toContain("권한");
  });
});
