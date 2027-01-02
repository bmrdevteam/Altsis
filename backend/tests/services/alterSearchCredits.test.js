/** 여러 학생의 수강 학점: 한 명 기준과 전체 합(#2646). 실제 SQL 실행기로 센다. */
import { creditLines, enrolledCredits, withoutCreditSums } from "../../src/services/alterSearchCredits.js";
import { summarizeNumericColumns } from "../../src/services/alterSearchAgg.js";
import { outerRowsText } from "../../src/services/alterSearchSqlShape.js";
import { runSelect } from "../../src/services/alterSearchSql.js";
import { runSearch } from "../../src/services/alterSearchRun.js";
import { costDeps, measureOne } from "../../src/alter/eval/search/searchCost.js";
import { buildCostSchool } from "../../src/alter/eval/search/searchCostSchool.js";

const row = (student, syllabus, title, point, grade = "2학년") => ({ id: `${student}-${syllabus}`, syllabus_id: syllabus, class_title: title, student_id: student, student_grade: grade, point });
const second = Array.from({ length: 16 }, (_, i) => `s${i + 1}`);
const enrollments = {
  name: "enrollments",
  columns: ["id", "syllabus_id", "class_title", "student_id", "student_grade", "point"],
  rows: [...second.flatMap((s) => [row(s, "sci", "2학년 과학", 3), row(s, "mix", "창의융합 프로젝트", 2)]), row("f1", "sci", "2학년 과학", 3, "1학년")],
};
const syllabi = { name: "syllabi", columns: ["id", "class_title", "point"], rows: [{ id: "sci", class_title: "2학년 과학", point: 3 }, { id: "mix", class_title: "창의융합 프로젝트", point: 2 }] };
const ask = (sql, loaded = [enrollments, syllabi]) => enrolledCredits({ sql, loaded, runSelect });
const EIGHTY = { students: 16, min: 5, max: 5, total: 80 };

test("결과 표의 모양이 달라도 2학년 16명은 한 명당 5학점, 전체 80학점이다", async () => {
  for (const sql of [
    "SELECT class_title, point, COUNT(DISTINCT student_id) AS n FROM enrollments WHERE student_grade = '2학년' GROUP BY class_title, point ORDER BY class_title;",
    "SELECT DISTINCT s.class_title, s.point FROM enrollments e JOIN syllabi s ON s.id = e.syllabus_id WHERE e.student_grade = '2학년' LIMIT 100",
    "SELECT student_id, SUM(point) AS total FROM enrollments AS e WHERE student_grade LIKE '2%' GROUP BY student_id",
  ]) expect([sql, await ask(sql)]).toEqual([sql, EIGHTY]);
});

test("학생마다 학점이 다르면 범위로 적는다", async () => {
  const credits = await ask("SELECT class_title, point FROM enrollments");
  expect(credits).toEqual({ students: 17, min: 3, max: 5, total: 83 });
  expect(creditLines(credits)[0]).toContain("한 명당 3~5학점(학생 17명 전체 83학점)");
});

test("한 학생, 학점을 읽지 않은 검색, 수업 표만 읽은 검색, 일부만 읽은 표, 셀 수 없는 문장에는 붙이지 않는다", async () => {
  for (const sql of [
    "SELECT class_title, point FROM enrollments WHERE student_id = 's1'",
    "SELECT class_title FROM enrollments WHERE student_grade = '2학년'",
    "SELECT class_title, point FROM syllabi",
    "SELECT point FROM enrollments UNION SELECT point FROM syllabi",
    "SELECT student_id, SUM(point) FROM enrollments GROUP BY student_id HAVING SUM(point) > 3",
  ]) expect([sql, await ask(sql)]).toEqual([sql, null]);
  expect(await ask("SELECT point FROM enrollments", [{ ...enrollments, truncated: true }])).toBeNull();
  expect(creditLines(null)).toEqual([]);
});

test("학생별로 세었으면 수업 행을 더한 5는 확정 값으로 내지 않는다", () => {
  const stats = summarizeNumericColumns(["class_title", "point", "n"], [{ class_title: "가", point: 3, n: 16 }, { class_title: "나", point: 2, n: 16 }]);
  expect(withoutCreditSums(stats, EIGHTY).some(({ column }) => column === "point")).toBe(false);
  expect(withoutCreditSums(stats, null)).toBe(stats);
  expect(creditLines(EIGHTY)[0]).toContain("한 명당 5학점(학생 16명 전체 80학점)");
});

test("바깥 문장의 FROM·WHERE만 떼어 낸다: 서브쿼리와 글자 속 낱말에 속지 않는다", () => {
  expect(outerRowsText("SELECT (SELECT MAX(point) FROM syllabi) m FROM enrollments WHERE class_title = 'group by limit' ORDER BY 1")).toBe("FROM enrollments WHERE class_title = 'group by limit'");
  expect(outerRowsText("WITH x AS (SELECT 1) SELECT * FROM x")).toBeNull();
});

test("검색 결과 글에 한 명 기준과 전체 합이 실리고 「합=5」는 없다. 합계 한 줄만 나온 검색에도 실린다", async () => {
  const school = buildCostSchool("small");
  const say = async (sql) => {
    const hooks = {};
    const deps = costDeps(hooks);
    const executeSearch = (args) => runSearch(args, { ...deps, loadCatalogTables: async () => [enrollments, syllabi], runSelect });
    return measureOne({ executeSearch, hooks, school, testCase: { question: "2학년 학생들이 듣는 수업 목록과 총 학점", sql: () => "```sql\n" + sql + "\n```", result: () => ({ columns: [], rows: [] }) }, path: "agent" });
  };
  const list = await say("SELECT class_title, point, COUNT(*) AS n FROM enrollments WHERE student_grade = '2학년' GROUP BY class_title, point");
  expect(list.error).toBe("");
  expect(list.text).toContain("한 명당 5학점(학생 16명 전체 80학점)");
  expect(list.text).not.toContain("합=5,");
  const one = await say("SELECT SUM(point) AS total FROM enrollments WHERE student_grade = '2학년'");
  expect(one.text).toContain("한 명당 5학점(학생 16명 전체 80학점)");
});
