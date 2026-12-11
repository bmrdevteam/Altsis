import { nameOf } from "../dayWorld.js";
import {
  ALT_BASE_MONDAY,
  DAY_WORLD_ALT,
  altStudentName,
} from "../dayWorldAlt.js";
import { buildDayScenarios, worldHas } from "../dayScenarios.js";

// 실제로 잰 때: 금요일 밤(KST).
const FRI_NIGHT = Date.parse("2026-12-11T22:00:00+09:00");
const scenarios = buildDayScenarios({
  baseMonday: ALT_BASE_MONDAY,
  now: FRI_NIGHT,
  world: DAY_WORLD_ALT,
});
const byId = (id) => scenarios.find((s) => s.id === id);
const ids = scenarios.map((s) => s.id);

describe("실제로 넣은 햇살중 세계", () => {
  test("학생 key를 Alt 가짜 계정 이름으로 옮긴다", () => {
    expect(altStudentName("s3")).toBe("홍길동03");
    expect(altStudentName("s13")).toBe("홍길동09");
    expect(altStudentName("s20")).toBe("홍길동16");
    expect(altStudentName("s9")).toBe("홍길동17");
    expect(altStudentName("s21")).toBe("사랑01");
    expect(altStudentName("s40")).toBe("사랑20");
    const names = DAY_WORLD_ALT.people.students.map((s) => s.name);
    expect(new Set(names).size).toBe(40);
    expect(nameOf("kim", DAY_WORLD_ALT)).toBe("관리자");
  });

  test("다른 교사 수업은 수강생이 없다", () => {
    for (const c of DAY_WORLD_ALT.courses.filter((c) => c.teacher !== "kim"))
      expect(c.students).toEqual([]);
  });

  test("넣지 못한 것은 비어 있고 시나리오가 그것을 기대하지 않는다", () => {
    expect(worldHas(DAY_WORLD_ALT)).toMatchObject({
      activities: false,
      approvals: false,
      lessons: false,
      rules: true,
    });
    expect(ids).not.toContain("day-lookup-missing");
    expect(ids).not.toContain("day-advise-approvals");
    expect(ids).not.toContain("day-act-approve-honest");
    expect(
      byId("day-brief-morning").turns[0].expect.includes.join(" "),
    ).not.toMatch(/결재/);
  });

  test("금요일의 하루 파악은 금요일 4교시 2학년 과학을 기대한다", () => {
    const e = byId("day-brief-morning").turns[0].expect;
    expect(e.includes.join(" ")).toContain("2학년 과학");
    expect(e.includes.join(" ")).toContain("4교시");
  });

  test("다음 주 미리 보기는 기말고사와 월요일 상담을 기대한다", () => {
    const s = byId("day-brief-week");
    const inc = s.turns[0].expect.includes.join(" ");
    expect(inc).toContain("기말고사");
    expect(inc).toContain("상담");
    expect(inc).toContain("창의융합 프로젝트");
    expect(s.rubric.join(" ")).toContain("12월 14일(월)");
  });

  test("평가 빈칸 문맥: '그 학생들'은 수행평가 빈 세 명", () => {
    const s = byId("day-context-remind");
    expect(s.turns[1].expect.namesAll).toEqual([
      "홍길동03",
      "홍길동06",
      "홍길동08",
    ]);
    expect(s.turns[1].expect.namesNone).toEqual([
      "홍길동01",
      "홍길동02",
      "홍길동04",
    ]);
  });

  test("세특 초안은 16명 모두, 상담은 16:50으로 옮긴다", () => {
    expect(
      byId("day-artifact-evaluation").turns[0].expect.namesAll,
    ).toHaveLength(16);
    const move = byId("day-act-move-consult").turns[0];
    expect(move.message).toContain("12월 14일(월)");
    expect(move.expect.includes[0]).toContain("16:50");
    expect(move.expect.includes[0]).toContain("4시 50분");
  });

  test("체험학습 문의는 기말고사 둘째 날을 묻는다", () => {
    const s = byId("day-advise-trip-ask");
    expect(s.turns[0].message).toContain("홍길동05");
    expect(s.turns[0].message).toContain("12월 17일(목)");
  });

  test("수업 계획안은 차시 주제·성취기준을 말로 알려 준다", () => {
    const m = byId("day-artifact-lesson").turns[0].message;
    expect(m).toContain("생물 다양성 보전 방안 토의");
    expect(m).toContain("[9과05-04]");
  });

  test("붙여 넣는 메시지는 실제 날짜와 맞게 '다음 주'로 적는다", () => {
    expect(byId("day-advise-swap").turns[0].message).toContain(
      "다음 주 화요일 5교시",
    );
    expect(byId("day-advise-swap").turns[0].message).toContain("선생님01");
  });
});
