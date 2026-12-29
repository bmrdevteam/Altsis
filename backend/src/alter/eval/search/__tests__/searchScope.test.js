/**
 * 범위가 좁은 수강 표(#900). 교사가 다른 교사 수업의 수강생 수를 수강 표로 세어 0명이라 답했다.
 * 수업 표의 수강 인원(student_count)으로 한 번 다시 묻고, 수강 표를 읽은 결과에는 그 범위를 붙인다.
 */
import { runSearch } from "../../../../services/alterSearchRun.js";
import { ENROLLMENTS_TABLE, enrollmentScope, searchTableSpec } from "../../../../services/alterSearchTables.js";
import { costDeps, measureOne } from "../searchCost.js";
import { buildCostSchool } from "../searchCostSchool.js";

const hooks = {};
const executeSearch = (args) => runSearch(args, costDeps(hooks));
const fence = (sql) => "```sql\n" + sql + "\n```";

/** 교사에게 보이는 수강 표가 일부만인 학교. */
const narrowSchool = () => {
  const school = buildCostSchool("small");
  const base = school.buildSearchCatalog;
  const scope = enrollmentScope({ role: "teacher" });
  return {
    ...school,
    buildSearchCatalog: async (args) => {
      const out = await base(args);
      return {
        ...out,
        specs: out.specs.map((spec) =>
          spec.name === "enrollments"
            ? searchTableSpec(spec.name, ENROLLMENTS_TABLE.description, spec.columns, spec.load, spec.count, { scope })
            : spec
        ),
      };
    },
  };
};

const COUNT_ENROLL = "SELECT COUNT(*) AS n FROM enrollments WHERE class_title = '2학년 과학'";
const COUNT_SYLLABI = "SELECT student_count FROM syllabi WHERE class_title = '2학년 과학'";

const headcountCase = (seen) => ({
  question: "2학년 과학 수강생 몇 명이야?",
  sql: (prompt, n) => {
    seen.push(prompt);
    return fence(n === 0 ? COUNT_ENROLL : COUNT_SYLLABI);
  },
  result: (sql) =>
    sql.includes("syllabi") ? { columns: ["student_count"], rows: [{ student_count: 17 }] } : { columns: ["n"], rows: [{ n: 0 }] },
});

describe("범위가 좁은 수강 표(#900)", () => {
  test("교사에게는 수강 표 설명에 범위와 수업 표의 수강 인원을 알린다", () => {
    expect(enrollmentScope({ staff: true, role: "teacher" })).toBe("");
    const spec = searchTableSpec("enrollments", ENROLLMENTS_TABLE.description, [], null, null, {
      scope: enrollmentScope({ role: "teacher" }),
    });
    expect(spec.scope).toBe("내가 개설했거나 멘토인 수업의 수강만 있음");
    expect(spec.description).toContain("syllabi.student_count");
  });

  test("수강 표에서 0명이면 수업 표로 한 번 다시 묻는다", async () => {
    const seen = [];
    const r = await measureOne({ executeSearch, hooks, school: narrowSchool(), testCase: headcountCase(seen), path: "agent" });
    expect(r.error).toBe("");
    expect(r.llmCalls).toBe(2);
    expect(seen[1]).toContain("syllabi.student_count");
    expect(r.text).toContain("17");
    expect(r.text).not.toContain("enrollments 표 범위");
  });

  test("다시 써도 수강 표를 읽었으면 결과에 그 범위를 붙인다", async () => {
    const testCase = {
      question: "2학년 과학 수강생 몇 명이야?",
      sql: () => fence(COUNT_ENROLL),
      result: () => ({ columns: ["n"], rows: [{ n: 0 }] }),
    };
    const r = await measureOne({ executeSearch, hooks, school: narrowSchool(), testCase, path: "agent" });
    expect(r.llmCalls).toBe(2);
    expect(r.text).toContain("enrollments 표 범위: 내가 개설했거나 멘토인 수업의 수강만 있음");
    expect(r.text).toContain("학교 전체 수치로 말하지");
  });

  test("범위가 학기 전체인 관리자는 다시 묻지 않는다", async () => {
    const seen = [];
    const r = await measureOne({
      executeSearch,
      hooks,
      school: buildCostSchool("small"),
      testCase: headcountCase(seen),
      path: "agent",
    });
    expect(r.llmCalls).toBe(1);
    expect(r.text).not.toContain("표 범위");
  });
});
