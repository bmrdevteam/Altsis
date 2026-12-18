/**
 * 계약 시험: get_my_courses는 수업 화면과 같은 수업을 본다(계획 1단계, 모델 없음, 메모리 DB).
 * 화면(frontend pages/courses/Index.tsx)은 같은 학기에서 두 목록을 부른다.
 * - 개설 탭: GET /syllabuses?season&user=나
 * - 담당 탭: GET /syllabuses?season&teacher=나
 * 도구의 courses(내가 가르치는 수업)는 담당 탭과, courses + openedOnly는 두 탭을 합친 것과 같아야 한다.
 * 다른 학교·지난 학기 수업은 어느 쪽에도 없다. 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as syllabusRoutes } from "../../../../routes/syllabuses.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { createAgentTools } from "../../registry.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SEASON_ID, seedContractSchool, toolCtx } from "./fixtureSchool.js";
import { gapsFor } from "./knownGaps.js";

// 컨트롤러가 끌어오는 p-queue는 ESM 전용이라 jest(바벨 변환)가 읽지 못한다(tests/services/aiRouteGateOrder.test.js와 같음).
// 수업 목록 조회는 큐를 쓰지 않으므로 빈 구현으로 대신한다.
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

const tool = createAgentTools().find((item) => item.name === "get_my_courses");

const titles = (rows = []) => [...new Set((rows || []).map((row) => row.classTitle))].sort();

const screenList = async (person, query) => {
  const out = await callScreen(syllabusRoutes, {
    path: "/",
    user: PEOPLE[person],
    academyId: EVAL_ACADEMY,
    query: { season: String(SEASON_ID), ...query },
  });
  expect(out.status).toBe(200);
  return titles(out.body?.syllabuses);
};

beforeAll(async () => {
  await startEvalMongo();
  await seedContractSchool();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(["teacher", "otherTeacher", "academyAdmin", "schoolManager"])("get_my_courses ↔ 수업 화면 (%s)", (person) => {
  let toolOut;
  let created;
  let mentoring;

  beforeAll(async () => {
    toolOut = await tool.execute(toolCtx(person), {});
    created = await screenList(person, { user: String(PEOPLE[person]._id) });
    mentoring = await screenList(person, { teacher: String(PEOPLE[person]._id) });
  });

  test("가르치는 수업(courses)은 담당 탭과 같다(알려진 차이만 허용)", () => {
    const gaps = gapsFor("get_my_courses", person);
    expect(titles(toolOut.courses)).toEqual([...new Set([...mentoring, ...gaps])].sort());
  });

  test("courses와 openedOnly를 합치면 개설 탭과 담당 탭을 합친 것과 같다", () => {
    expect(titles([...(toolOut.courses || []), ...(toolOut.openedOnly || [])])).toEqual([...new Set([...created, ...mentoring])].sort());
  });

  test("다른 학교·지난 학기 수업은 어느 쪽에도 없다", () => {
    const all = titles([...(toolOut.courses || []), ...(toolOut.openedOnly || [])]);
    for (const list of [all, created, mentoring]) {
      expect(list).not.toContain("옆학교수업");
      expect(list).not.toContain("지난학기");
    }
  });
});

describe("알려진 차이 목록이 지금 동작과 맞다", () => {
  test("옛수업: 도구는 김교사가 가르친다고 보고, 담당 탭에는 없다", async () => {
    const out = await tool.execute(toolCtx("teacher"), {});
    const mentoring = await screenList("teacher", { teacher: String(PEOPLE.teacher._id) });
    expect(titles(out.courses)).toContain("옛수업");
    expect(mentoring).not.toContain("옛수업");
  });
});

describe("화면 라우트를 미들웨어까지 돌린다", () => {
  test("로그인하지 않으면 화면은 401이다", async () => {
    const out = await callScreen(syllabusRoutes, { path: "/", academyId: EVAL_ACADEMY, query: { season: String(SEASON_ID) } });
    expect(out.status).toBe(401);
  });
});
