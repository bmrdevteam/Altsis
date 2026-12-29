/**
 * 계약 시험: get_classroom_usage는 강의실 화면과 같은 강의실·수업·시간을 본다(모델 없음, 메모리 DB).
 * 화면(frontend pages/courses/view/_components/ClassroomTimePopup.tsx, pages/dev/Classrooms.tsx)은
 * 학기(GET /seasons/:id)의 classrooms를 돌며 강의실마다 GET /syllabuses?season&classroom= 으로 수업을 읽는다.
 * 그래서 화면에는 학기 목록에 있는 강의실만 보인다. 목록에 없는 강의실은 도구만 listed:false로 알려 준다(의도한 차이).
 * 요일·교시는 양쪽 모두 tools/lib/timeBlock.js로 읽는다. 비교하는 것은 어느 강의실을 어느 수업이 언제 쓰는지다.
 */
import { router as seasonRoutes } from "../../../../routes/seasons.js";
import { router as syllabusRoutes } from "../../../../routes/syllabuses.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { blockDay, blockPeriod } from "../../lib/timeBlock.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SEASON_ID, seedContractSchool, toolCtx } from "./fixtureSchool.js";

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

const tool = contractTool("get_classroom_usage");

const usesOf = (courses = []) =>
  courses
    .flatMap((course) => (course.time || []).map((block) => `${blockDay(block)} ${blockPeriod(block)}교시 ${course.classTitle}`))
    .sort();

/** 화면이 보여 주는 강의실 → 쓰는 수업·시간. */
const screenUsage = async (person) => {
  const user = PEOPLE[person];
  const season = await callScreen(seasonRoutes, { path: `/${SEASON_ID}`, user, academyId: EVAL_ACADEMY });
  expect(season.status).toBe(200);
  const out = {};
  for (const room of season.body.season.classrooms || []) {
    const list = await callScreen(syllabusRoutes, { path: "/", user, academyId: EVAL_ACADEMY, query: { season: String(SEASON_ID), classroom: room } });
    expect(list.status).toBe(200);
    out[room] = usesOf(list.body.syllabuses);
  }
  return out;
};

const toolUsage = (result) => Object.fromEntries((result.rooms || []).filter((row) => row.listed).map((row) => [row.room, [...row.uses].sort()]));

beforeAll(async () => {
  await startEvalMongo();
  await seedContractSchool();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(["teacher", "otherTeacher", "academyAdmin", "schoolManager"])("get_classroom_usage ↔ 강의실 화면 (%s)", (person) => {
  let screen;

  beforeAll(async () => {
    screen = await screenUsage(person);
  });

  test("학기 목록의 강의실마다 쓰는 수업과 요일·교시가 화면과 같다", async () => {
    const out = await tool.execute(toolCtx(person), {});
    expect(toolUsage(out)).toEqual(screen);
  });

  test("학기 목록에 없는 강의실은 화면에 없고 도구만 listed:false로 알려 준다", async () => {
    const out = await tool.execute(toolCtx(person), {});
    const unlisted = (out.rooms || []).filter((row) => !row.listed).map((row) => row.room);
    expect(unlisted).toEqual(["임시교실"]);
    expect(Object.keys(screen)).not.toContain("임시교실");
  });

  test("월요일 1교시에 쓰는 강의실과 빈 강의실이 화면과 같다", async () => {
    const out = await tool.execute(toolCtx(person), { day: "월", period: 1 });
    const busyOnScreen = Object.keys(screen).filter((room) => screen[room].some((use) => use.startsWith("월 1교시 ")));
    const listed = Object.keys(screen);
    expect((out.busy || []).map((row) => row.room).filter((room) => listed.includes(room)).sort()).toEqual(busyOnScreen.sort());
    expect((out.free || []).filter((room) => listed.includes(room)).sort()).toEqual(listed.filter((room) => !busyOnScreen.includes(room)).sort());
  });
});

describe("다른 학기·다른 학교 수업은 강의실 사용에 없다", () => {
  test("지난학기·옆학교수업이 도구와 화면 어디에도 없다", async () => {
    const out = await tool.execute(toolCtx("teacher"), {});
    const screen = await screenUsage("teacher");
    const all = [...(out.rooms || []).flatMap((row) => row.uses), ...Object.values(screen).flat()].join(" ");
    expect(all).not.toContain("지난학기");
    expect(all).not.toContain("옆학교수업");
  });
});

describe("학생", () => {
  test("도구는 학생에게 강의실 사용을 주지 않는다(교사 읽기 도구)", async () => {
    const out = await tool.execute(toolCtx("student"), {});
    expect(out.rooms || []).toEqual([]);
    expect(String(out.summary)).toContain("권한");
  });
});
