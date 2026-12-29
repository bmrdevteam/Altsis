import getMyStudents, { requestedCourse, studentCountView } from "../defs/getMyStudents.tool.js";
import { courseCounts, gradeCounts } from "../lib/myStudents.js";
import { mustSayLines, partChecks, stated } from "../../core/counts.js";

describe("내 학생 학년별 셈(2026-12-11 9차: 담임반과 수업 학생을 나누지 않음, 기준 학기 없음)", () => {
  const rows = [
    { name: "가", grade: "10학년", relations: ["담임"] },
    { name: "나", grade: "10학년", relations: ["부담임", "문학"] },
    { name: "다", grade: "10학년", relations: ["문학"] },
    { name: "라", grade: "11학년", relations: ["과학"] },
    { name: "마", grade: "", relations: ["과학"] },
    { name: "바", grade: "9학년", relations: ["담임"] },
  ];

  test("학년 차례로 담임·부담임 반과 수업에서만 만나는 학생을 센다", () => {
    expect(gradeCounts(rows)).toEqual([
      { grade: "9학년", homeroom: 1, coursesOnly: 0 },
      { grade: "10학년", homeroom: 2, coursesOnly: 1 },
      { grade: "11학년", homeroom: 0, coursesOnly: 1 },
      { grade: "", homeroom: 0, coursesOnly: 1 },
    ]);
  });

  test("둘 다 있으면 열을 나눈 표와 합계·기준 사실을 만든다", () => {
    const view = studentCountView(gradeCounts(rows), "2026학년도 4쿼터");
    expect(view.table.split("\n")).toEqual([
      "| 학년 | 담임·부담임 반 | 수업에서만 | 합계 |",
      "| --- | ---: | ---: | ---: |",
      "| 9학년 | 1명 | 0명 | 1명 |",
      "| 10학년 | 2명 | 1명 | 3명 |",
      "| 11학년 | 0명 | 1명 | 1명 |",
      "| 학년 미기재 | 0명 | 1명 | 1명 |",
      "| **합계** | 3명 | 3명 | **6명** |",
    ]);
    expect(mustSayLines(view.mustSay)).toEqual(["맡은 학생: 6명", "기준: 2026학년도 4쿼터"]);
    expect(partChecks(view.mustSay)).toEqual([{ label: "담임·부담임 반", n: 3, unit: "명" }, { label: "수업에서만", n: 3, unit: "명" }]);
  });

  test("수업 학생만 있으면 학년별 한 열 표다", () => {
    const view = studentCountView(gradeCounts(rows.filter((row) => row.relations[0] === "문학" || row.relations[0] === "과학")), "");
    expect(view.table).toContain("| 학년 | 학생 수 |");
    expect(mustSayLines(view.mustSay)).toEqual(["맡은 학생: 3명"]);
  });

  test("도구가 표와 사실을 내고, 덜 센 명단이면 내지 않는다", async () => {
    const base = {
      academyId: "a",
      seasonId: "s",
      school: { _id: "sc" },
      season: { year: "2026학년도", term: "4쿼터" },
      user: { _id: "u", auth: "owner" },
      schoolRole: "teacher",
      isTeacher: true,
    };
    const students = rows.map(({ name, grade, relations }) => ({ name, grade, relations }));
    const full = await getMyStudents.handler(
      { ...base, listMyStudents: async () => ({ total: 6, students, counts: gradeCounts(rows), courses: [] }) },
      {}
    );
    expect(full.error).toBeUndefined();
    expect(full.table).toContain("| **합계** | 3명 | 3명 | **6명** |");
    expect(full.summary).toContain("table을 그대로");
    expect(mustSayLines(full.mustSay)).toContain("기준: 2026학년도 4쿼터");
    const partial = await getMyStudents.handler(
      { ...base, listMyStudents: async () => ({ total: 6, students, counts: gradeCounts(rows), partial: true, courses: [] }) },
      {}
    );
    expect(partial.table).toBeUndefined();
    expect(mustSayLines(partial.mustSay)).toEqual([]);
  });
});

describe("꼭 전할 사실은 요청 범위를 따른다(2026-12-12: 1학년 과학 명단 14명에 '모두 30명'이 붙음)", () => {
  const base = {
    academyId: "a",
    seasonId: "s",
    school: { _id: "sc" },
    season: { year: "2026", term: "2학기" },
    user: { _id: "u", auth: "owner" },
    schoolRole: "teacher",
    isTeacher: true,
  };
  const rows = [
    { name: "가", grade: "1학년", relations: ["담임", "1학년 과학"] },
    { name: "나", grade: "1학년", relations: ["1학년 과학"] },
    { name: "다", grade: "2학년", relations: ["2학년 과학"] },
    { name: "라", grade: "1학년", relations: ["담임"] },
  ];
  const found = {
    total: 4,
    students: rows,
    counts: gradeCounts(rows),
    byCourse: courseCounts(rows),
    courses: ["1학년 과학", "2학년 과학"],
  };

  test("수업마다 수강생 수를 센다(담임·부담임은 수업이 아니다)", () => {
    expect(courseCounts(rows)).toEqual({ "1학년 과학": 2, "2학년 과학": 1 });
  });

  test("이번 말이 수업 하나를 말하면 그 수업 수강생 수만 사실로 낸다", async () => {
    const out = await getMyStudents.handler(
      { ...base, userMessage: "1학년 과학 듣는 학생 명단이랑 결재할 거 알려줘", listMyStudents: async () => found },
      {}
    );
    expect(mustSayLines(out.mustSay)).toEqual(["1학년 과학 수강생: 2명"]);
    expect(out.table).toBeUndefined();
    expect(out.summary).toContain("요청한 1학년 과학 수강생은 2명");
  });

  test("수업 이름이 없거나 둘이 똑같이 맞으면 전체 합계를 그대로 둔다", async () => {
    for (const userMessage of ["내 학생 몇 명이야?", "과학 듣는 애들"]) {
      const out = await getMyStudents.handler({ ...base, userMessage, listMyStudents: async () => found }, {});
      expect(mustSayLines(out.mustSay)[0]).toContain("맡은 학생: 4명");
    }
  });

  test("모델이 더 넓은 이름(과학)으로 불러도 요청한 수업 수만 사실로 낸다", async () => {
    const out = await getMyStudents.handler(
      { ...base, userMessage: "1학년 과학 듣는 학생 명단", listMyStudents: async () => ({ ...found, courseQuery: "과학" }) },
      { course: "과학" }
    );
    expect(mustSayLines(out.mustSay)).toEqual(["1학년 과학 수강생: 2명"]);
    expect(out.students.map((row) => row.name)).toEqual(["가", "나"]);
    expect(out.total).toBe(2);
    expect(out.summary).toContain("‘과학’에 맞는 수업 중 요청한 1학년 과학 수강생만");
  });

  test("수업 인자 없이 부른 넓은 명단은 거르지 않고 사실만 좁힌다", async () => {
    const out = await getMyStudents.handler(
      { ...base, userMessage: "1학년 과학 듣는 학생 명단", listMyStudents: async () => found },
      {}
    );
    expect(out.students).toHaveLength(4);
    expect(mustSayLines(out.mustSay)).toEqual(["1학년 과학 수강생: 2명"]);
  });

  test("결과가 그 수업 하나뿐이면 결과의 셈이 곧 요청 범위다", () => {
    expect(requestedCourse({ ...found, courses: ["1학년 과학"] }, "1학년 과학 명단")).toBeNull();
  });
});
