/**
 * 계약 시험: 학교 일정(get_calendar)과 내 일정(get_my_calendar)은 캘린더 화면과 같은 일정을 본다(모델 없음, 메모리 DB).
 * 화면(frontend components/calendarV2/Calendar.tsx)은 GET /calendar-events?startDate&endDate&school=지금학교 를 부른다.
 * scope를 주지 않으므로 학교 일정과 본인 개인 일정이 함께 온다. 반복 일정은 회차로 펼쳐 온다.
 * 비교 키는 「제목|서울 시각」(tools/lib/wallTime.js seoulStamp, 하루 종일이면 날짜만).
 * get_my_calendar의 수업(kind class)은 시간표에서 만든 것이라 동기화 전에는 화면 캘린더에 없다. 이 시험은 개인·학교만 비교한다.
 * 지금 다른 곳은 knownGaps.js에 적힌 것만 허용한다.
 */
import { router as calendarRoutes } from "../../../../routes/calendarEvents.js";
import { EVAL_ACADEMY, startEvalMongo, stopEvalMongo } from "../../../eval/mongo.js";
import { seoulRangeEdge, seoulStamp } from "../../lib/wallTime.js";
import { contractTool } from "./contractTool.js";
import { callScreen } from "./screenRoute.js";
import { PEOPLE, SCHOOL, seedContractSchool, toolCtx } from "./fixtureSchool.js";
import { WEEK, seedContractCalendar } from "./fixtureCalendar.js";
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

const schoolCalendar = contractTool("get_calendar");
const myCalendar = contractTool("get_my_calendar");
const TEACHERS = ["teacher", "otherTeacher", "academyAdmin", "schoolManager"];

const sorted = (list) => [...new Set(list)].sort();

/** 화면이 이번 주에 보여 주는 일정. scope별 「제목|서울 시각」. */
const screenWeek = async (person) => {
  const out = await callScreen(calendarRoutes, {
    path: "/",
    user: PEOPLE[person],
    academyId: EVAL_ACADEMY,
    query: {
      startDate: seoulRangeEdge(WEEK.start, "start").toISOString(),
      endDate: seoulRangeEdge(WEEK.end, "end").toISOString(),
      school: String(SCHOOL._id),
    },
  });
  expect(out.status).toBe(200);
  const keys = (scope) =>
    sorted((out.body.calendarEvents || []).filter((e) => e.scope === scope).map((e) => `${e.title}|${seoulStamp(e.start, e.isAllDay === true)}`));
  return { school: keys("school"), personal: keys("personal") };
};

/** 화면 키에서 화면에만 있는 알려진 차이를 빼고 도구에만 있는 차이를 더한 것 = 도구가 보여야 할 키. */
const expected = (screenKeys, tool, person, part) => {
  const screenOnly = gapsFor(tool, person, "screen", part);
  return sorted([...screenKeys.filter((key) => !screenOnly.includes(key)), ...gapsFor(tool, person, "tool", part)]);
};

beforeAll(async () => {
  await startEvalMongo();
  await seedContractSchool();
  await seedContractCalendar();
}, 120000);

afterAll(async () => {
  await stopEvalMongo();
});

describe.each(TEACHERS)("get_calendar ↔ 캘린더 화면의 학교 일정 (%s)", (person) => {
  test("이번 주 학교 일정(반복 회차 포함)이 화면과 같다(알려진 차이만 허용)", async () => {
    const out = await schoolCalendar.execute(toolCtx(person), WEEK);
    const keys = sorted([
      ...(out.events || []).map((e) => `${e.title}|${e.start}`),
      ...(out.routine || []).flatMap((r) => r.times.map((time) => `${r.title}|${time}`)),
    ]);
    const screen = await screenWeek(person);
    expect(keys).toEqual(expected(screen.school, "get_calendar", person, "school"));
  });
});

describe.each(TEACHERS)("get_my_calendar ↔ 캘린더 화면 (%s)", (person) => {
  let out;
  let screen;

  beforeAll(async () => {
    out = await myCalendar.execute(toolCtx(person), WEEK);
    screen = await screenWeek(person);
  });

  const toolKeys = (kind) => sorted((out.events || []).filter((e) => e.kind === kind).map((e) => `${e.title}|${e.start}`));

  test("개인 일정이 화면과 같다(알려진 차이만 허용)", () => {
    expect(toolKeys("personal")).toEqual(expected(screen.personal, "get_my_calendar", person, "personal"));
  });

  test("학교 일정이 화면과 같다(알려진 차이만 허용)", () => {
    expect(toolKeys("school")).toEqual(expected(screen.school, "get_my_calendar", person, "school"));
  });
});

describe("어느 쪽에도 나오면 안 되는 일정", () => {
  test.each(TEACHERS)("다른 학교·지난·숨긴 일정과 남의 개인 일정이 없다 (%s)", async (person) => {
    const mine = await myCalendar.execute(toolCtx(person), WEEK);
    const school = await schoolCalendar.execute(toolCtx(person), WEEK);
    const screen = await screenWeek(person);
    const all = [
      ...(mine.events || []).map((e) => e.title),
      ...(school.events || []).map((e) => e.title),
      ...(school.routine || []).map((r) => r.title),
      ...screen.school,
      ...screen.personal,
    ].join(" ");
    for (const title of ["옆학교행사", "지난행사", "숨긴행사"]) expect(all).not.toContain(title);
    if (person !== "teacher") expect(all).not.toContain("김교사");
    if (person !== "otherTeacher") expect(all).not.toContain("이교사메모");
  });
});

describe("학생", () => {
  test("학교 일정 도구는 학생에게 일정을 주지 않는다(교사 읽기 도구)", async () => {
    const out = await schoolCalendar.execute(toolCtx("student"), WEEK);
    expect(out.events || []).toEqual([]);
    expect(String(out.summary)).toContain("권한");
  });

  test("학생 모드에서 내 일정은 개인 일정만 주고 학교 일정은 넣지 않는다", async () => {
    const ctx = toolCtx("student", { academy: { aiEnabled: true, alterStudentModeEnabled: true }, mode: "chat" });
    const out = await myCalendar.execute(ctx, WEEK);
    expect(out.error).toBeUndefined();
    expect((out.events || []).filter((e) => e.kind === "school")).toEqual([]);
    const screen = await screenWeek("student");
    expect(sorted((out.events || []).filter((e) => e.kind === "personal").map((e) => `${e.title}|${e.start}`))).toEqual(screen.personal);
  });
});
