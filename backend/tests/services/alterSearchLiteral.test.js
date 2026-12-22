/**
 * 따옴표 글자는 코드가 센다(#1242 17라운드).
 */
import { quotedTitleFacts } from "../../src/services/alterSearchLiteral.js";
import { factLine } from "../../src/alter/core/counts.js";

const spec = (name, columns) => ({ name, columns: columns.map((col) => ({ name: col })) });
const SPECS = [spec("forms", ["id", "title", "question_count"]), spec("admin_forms", ["id", "title"]), spec("boards", ["id", "name"])];
const ROWS = {
  admin_forms: [
    { title: "[Muse 시험] 신청 양식 2" },
    { title: "[Muse 시험] 방과후 신청 확인서 1933" },
    { title: "Muse 시험 신청 확인서 1933 최종" },
    { title: "시간표" },
  ],
  forms: [{ title: "별무리학교 결재 시스템", question_count: 4 }, { title: "[muse 시험] 퀴즈", question_count: 3 }],
};
let load;

describe("quotedTitleFacts", () => {
  beforeEach(() => {
    load = jest.fn(async (specs, names) => names.map((name) => ({ name, rows: ROWS[name] || [], truncated: false })));
  });

  test("한 양식 표만 읽은 SQL이어도 두 양식 표에서 따옴표 글자 그대로 든 제목을 센다", async () => {
    const facts = await quotedTitleFacts({
      question: "'[Muse 시험]'이 들어간 양식\n(사용자가 따옴표로 준 글자, 그대로 찾기: '[Muse 시험]')",
      specs: SPECS,
      tables: ["forms"],
      load,
    });
    expect(load).toHaveBeenCalledWith(SPECS, ["forms", "admin_forms"], { grade: undefined });
    expect(facts.map(factLine)).toEqual([
      "제목에 '[Muse 시험]'이 그대로 든 보드 활동 양식: 1개: 「[muse 시험] 퀴즈」 질문 3개",
      "제목에 '[Muse 시험]'이 그대로 든 관리자 양식: 2개: 「[Muse 시험] 신청 양식 2」, 「[Muse 시험] 방과후 신청 확인서 1933」",
    ]);
  });

  test("따옴표가 없거나 제목 칸 있는 표가 아니면 읽지 않는다", async () => {
    expect(await quotedTitleFacts({ question: "양식 목록", specs: SPECS, tables: ["forms"], load })).toEqual([]);
    expect(await quotedTitleFacts({ question: "'개발팀' 보드", specs: SPECS, tables: ["boards"], load })).toEqual([]);
    expect(load).not.toHaveBeenCalled();
  });

  test("읽기에 실패하면 사실 없이 넘어간다", async () => {
    const broken = jest.fn(async () => {
      throw new Error("db");
    });
    expect(await quotedTitleFacts({ question: "'[A]' 양식", specs: SPECS, tables: ["admin_forms"], load: broken })).toEqual([]);
  });
});

describe("따옴표 수업 이름(#2434)", () => {
  test("수강 표가 0행이어도 수업 표에서 그 수업과 수강 인원을 센다", async () => {
    const specs = [spec("syllabi", ["id", "class_title", "student_count", "student_limit"]), spec("enrollments", ["id", "class_title"])];
    const rows = { syllabi: [{ class_title: "1학년 국어", student_count: 0, student_limit: 20 }, { class_title: "1학년 과학", student_count: 14, student_limit: 20 }] };
    const loadCourses = jest.fn(async (s, names) => names.map((name) => ({ name, rows: rows[name] || [] })));
    const facts = await quotedTitleFacts({ question: "「1학년 국어」 수업 수강생은 몇 명이야?", specs, tables: ["enrollments"], load: loadCourses });
    expect(loadCourses).toHaveBeenCalledWith(specs, ["syllabi"], { grade: undefined });
    expect(facts.map(factLine)).toEqual(["이번 학기 수업 목록에서 이름에 '1학년 국어'가 든 수업: 1개(수업 이름과 수강 인원을 수업 표의 같은 행에서 함께 읽음): 「1학년 국어」 수강 0명/정원 20"]);
  });
});
