import { asksCoursePlan, coursePlanText, infoText } from "../lib/coursePlan.js";
import getMyCourses, { myCoursesResult } from "../defs/getMyCourses.tool.js";

const fields = [
  { id: "c1", name: "수업 목표" },
  { id: "c2", name: "단원 및 진도" },
  { id: "c3", name: "평가 계획" },
];

describe("수업계획서를 계획·진도 요청에 함께 준다(2026-12-12 햇살중: 계획서와 상관없는 일반 활동 22차시)", () => {
  test("계획·진도 요청만 고른다", () => {
    expect(asksCoursePlan("방학 전까지 남은 수업 계획 세워 줘")).toBe(true);
    expect(asksCoursePlan("다음 단원 진도 어디까지야")).toBe(true);
    expect(asksCoursePlan("오늘 내 수업 몇 개야")).toBe(false);
  });

  test("칸 이름을 붙이고 태그와 빈 칸은 뺀다", () => {
    const info = { c1: "<p>생태계 구성 요소를 설명한다</p>", c2: ["생태계와 환경", "생물 다양성 [9과05-04]"], c3: "" };
    expect(coursePlanText(info, fields)).toBe("수업 목표: 생태계 구성 요소를 설명한다 / 단원 및 진도: 생태계와 환경, 생물 다양성 [9과05-04]");
    expect(coursePlanText({ "수업 목표": "관찰" }, [])).toBe("수업 목표: 관찰");
    expect(coursePlanText(null, fields)).toBe("");
    expect(infoText({ a: { b: "깊은 값" } })).toBe("깊은 값");
  });

  test("길면 자른다", () => {
    expect(coursePlanText({ c1: "가".repeat(2000) }, fields, 100).length).toBe(100);
  });

  test("계획서가 있으면 쓰는 법을, 없으면 비었다고 적는다", () => {
    const course = { classTitle: "2학년 과학", teaches: true, time: [{ label: "화5", day: "화" }] };
    const withPlan = myCoursesResult([{ ...course, plan: "단원 및 진도: 생물 다양성" }], { userMessage: "남은 수업 계획 세워 줘" });
    expect(withPlan.courses[0].plan).toBe("단원 및 진도: 생물 다양성");
    expect(withPlan.summary).toContain("plan 1개는 선생님이 쓴 수업계획서");
    const empty = myCoursesResult([course], { userMessage: "남은 수업 계획 세워 줘" });
    expect(empty.summary).toContain("수업계획서가 비어 있어");
    expect(myCoursesResult([course], { userMessage: "오늘 수업" }).summary).not.toContain("수업계획서");
  });

  test("도구 결과에 계획서 원본(info)은 나가지 않는다", async () => {
    const ctx = {
      academyId: "a1",
      school: { _id: "s1" },
      seasonId: "5f0000000000000000000001",
      user: { _id: "u1", auth: "owner" },
      userMessage: "방학 전까지 과학 수업 계획 세워 줘",
      now: "2026-12-11T19:00:00Z",
      listMyCourses: async () => [{ classTitle: "2학년 과학", teaches: true, time: [{ label: "화5", day: "화" }], info: { c2: "생물 다양성" } }],
      loadSeason: async () => ({ period: { end: "2027-02-12" }, formSyllabus: { data: [{ type: "table", data: { table: [[{ type: "input", id: "c2", name: "단원 및 진도" }]] } }] } }),
      listSchoolEvents: async () => [],
    };
    const out = await getMyCourses.handler(ctx, {});
    expect(out.error).toBeUndefined();
    expect(out.courses[0].info).toBeUndefined();
    expect(out.courses[0].plan).toBe("단원 및 진도: 생물 다양성");
  });
});
