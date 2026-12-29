import { courseInfoLabels, formDraftProblems, syllabusCourseInfoNote } from "../../src/services/formDraft.js";

const p = (text) => ({ type: "paragraph", data: { text } });
const input = () => ({ type: "input", data: { text: "" } });
const draft = (rows, formType = "syllabus") => ({
  writeMode: "create",
  formType,
  title: "2학년 과학 강의계획서",
  blocks: [{ id: "t1", type: "table", data: { table: rows } }],
});

describe("강의계획서의 수업 정보 칸 (#742)", () => {
  const header = draft([
    [p("과목명"), input(), p("담당 교사"), input()],
    [p("강의실"), input(), p("수업 시간"), input()],
    [p("개설배경"), input(), p("수업 목표"), input()],
  ]);

  test("계획서 위에 저절로 나오는 항목을 찾는다", () => {
    expect(courseInfoLabels(header)).toEqual(["과목명", "담당 교사", "강의실", "수업 시간"]);
    expect(formDraftProblems(header).some((x) => x.kind === "courseInfo")).toBe(true);
  });

  test("교사가 채울 칸만 있으면 문제가 아니다", () => {
    const ok = draft([[p("개설배경"), input()], [p("수업 목표"), input()]]);
    expect(formDraftProblems(ok).some((x) => x.kind === "courseInfo")).toBe(false);
  });

  test("출력 양식은 보지 않는다", () => {
    expect(courseInfoLabels({ ...header, formType: "print" })).toEqual([]);
  });

  test("데이터 연결을 바란 강의계획서 요청에는 사실을 알린다", () => {
    expect(syllabusCourseInfoNote("syllabus", "수업 데이터에서 자동으로 불러오게 해줘")).toContain("계획서 위에 저절로");
    expect(syllabusCourseInfoNote("syllabus", "주차별 계획 표를 넣어줘")).toBe("");
    expect(syllabusCourseInfoNote("print", "데이터 연결")).toBe("");
  });
});

describe("강의계획서 안내문의 자동 표시 말 (#742 재검증)", () => {
  const withIntro = (text) => ({
    writeMode: "create",
    formType: "syllabus",
    title: "2학년 과학 강의계획서",
    blocks: [{ id: "i1", type: "paragraph", data: { text } }],
  });

  test("양식 안에서 수업 값이 자동으로 표시된다고 하면 고치게 한다", () => {
    const wrong = withIntro("과목명·담당 교사·강의실·수업 시간·수강 인원은 수업 데이터에서 자동으로 표시됩니다.");
    expect(formDraftProblems(wrong).some((x) => x.kind === "autoClaim")).toBe(true);
  });

  test("계획서 위쪽에 보인다고 밝히면 맞는 말이다", () => {
    const right = withIntro("과목·강의실·시간·수강 인원은 계획서 위쪽에 자동으로 표시됩니다. 아래 칸은 교사가 채웁니다.");
    expect(formDraftProblems(right).some((x) => x.kind === "autoClaim")).toBe(false);
    expect(formDraftProblems({ ...withIntro("자동으로 표시됩니다"), formType: "print" }).some((x) => x.kind === "autoClaim")).toBe(false);
  });
});
