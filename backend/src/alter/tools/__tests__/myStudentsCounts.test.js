import getMyStudents, { studentCountView } from "../defs/getMyStudents.tool.js";
import { gradeCounts } from "../lib/myStudents.js";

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
    expect(view.answerFacts).toEqual(["맡은 학생: 모두 6명, 담임·부담임 반 3명, 수업에서만 3명", "기준: 2026학년도 4쿼터"]);
  });

  test("수업 학생만 있으면 학년별 한 열 표다", () => {
    const view = studentCountView(gradeCounts(rows.filter((row) => row.relations[0] === "문학" || row.relations[0] === "과학")), "");
    expect(view.table).toContain("| 학년 | 학생 수 |");
    expect(view.answerFacts).toEqual(["맡은 학생: 모두 3명"]);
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
    expect(full.answerFacts).toContain("기준: 2026학년도 4쿼터");
    const partial = await getMyStudents.handler(
      { ...base, listMyStudents: async () => ({ total: 6, students, counts: gradeCounts(rows), partial: true, courses: [] }) },
      {}
    );
    expect(partial.table).toBeUndefined();
    expect(partial.answerFacts).toBeUndefined();
  });
});
