/**
 * 문서 자료 조립(utils/docData.js): 예전 브라우저 getDBData와 같은 평가 행, 학생에게 열린 평가 항목만, 렌더러용 기록 양식.
 */
import {
  archiveFileRefs,
  formArchiveRenderSchema,
  groupEvaluationRows,
  pickArchive,
  studentEvaluation,
  studentEvaluationLabelsBySeason,
  subjectLabelsBySeason,
} from "../../src/utils/docData.js";

const seasons = [
  {
    _id: "s1",
    subjects: { label: ["교과", "과목"] },
    formEvaluation: [
      { label: "성취도", authOption: "editByTeacherAndStudentCanView" },
      { label: "교사메모", authOption: "editByTeacher" },
      { label: "자기평가", authOption: "editByStudent" },
      { label: "숨김", auth: { view: { student: false }, edit: { student: false } } },
    ],
  },
  { _id: "s2", subjects: { label: ["교과", "과목"] }, formEvaluation: [{ label: "성취도", authOption: "editByTeacher" }] },
];

describe("groupEvaluationRows", () => {
  test("같은 학년도·교과는 한 행, 학기 단위수는 더하고 연도별은 첫 수강 값", () => {
    const enrollments = [
      { season: "s1", year: "2026학년도", term: "1학기", subject: ["국어", "문학"], point: 2, studentGrade: "2", evaluation: { 성취도: "A" } },
      { season: "s1", year: "2026학년도", term: "1학기", subject: ["국어", "문학"], point: 1, studentGrade: "2", evaluation: { 성취도: "B" } },
      { season: "s2", year: "2026학년도", term: "2학기", subject: ["수학", "대수"], point: 3, studentGrade: "2", evaluation: { 성취도: "C" } },
    ];
    const rows = groupEvaluationRows(enrollments, subjectLabelsBySeason(seasons));
    expect(rows).toHaveLength(2);
    const korean = rows.find((r) => r.교과 === "국어");
    expect(korean).toMatchObject({
      id: "2026학년도국어,문학",
      학년도: "2026학년도",
      학년: "2",
      과목: "문학",
      "1학기/단위수": 3,
      "1학기/성취도": "B",
      "연도별/성취도": "A",
    });
    expect(rows.map((r) => r.교과)).toEqual(["국어", "수학"]);
  });

  test("교과목 항목은 교과목의 이름으로 찾아 칸으로 더한다", () => {
    const items = { labels: ["영어"], names: [{ column: "과목", name: "문학", values: [{ label: "영어", value: "Literature" }] }] };
    const enrollment = { season: "s1", year: "2025학년도", term: "1학기", subject: ["국어", "문학"], point: 2 };
    const [row] = groupEvaluationRows([enrollment], subjectLabelsBySeason(seasons), items);
    expect(row).toMatchObject({ 과목: "문학", "과목/영어": "Literature", "교과/영어": "" });
  });

  test("빈 목록은 빈 행", () => {
    expect(groupEvaluationRows([], new Map())).toEqual([]);
  });
});

describe("student evaluation filter", () => {
  test("학생에게 열린 항목(보기·학생 입력)만 남기고 교사 전용·숨김은 뺀다", () => {
    const labels = studentEvaluationLabelsBySeason(seasons);
    expect([...labels.get("s1")].sort()).toEqual(["성취도", "자기평가"]);
    expect(
      studentEvaluation({ season: "s1", evaluation: { 성취도: "A", 교사메모: "비밀", 자기평가: "좋음", 숨김: "x" } }, labels)
    ).toEqual({ 성취도: "A", 자기평가: "좋음" });
    expect(labels.get("s2").size).toBe(0);
  });

  test("학기 양식을 모르면 아무 항목도 내보내지 않는다", () => {
    expect(studentEvaluation({ season: "gone", evaluation: { 성취도: "A" } }, new Map())).toEqual({});
  });
});

describe("archive helpers", () => {
  const formArchive = [
    { label: "인적 사항", dataType: "object", fields: [{ label: "이름", type: "input" }, { label: "사진", type: "file-image" }] },
    { label: "봉사", dataType: "array", fields: [{ label: "시간", type: "input-number", total: true, runningTotal: true }] },
  ];

  test("렌더러용 기록 양식은 합산·누계 설정만 남긴다", () => {
    expect(formArchiveRenderSchema(formArchive)[1]).toEqual({
      label: "봉사",
      dataType: "array",
      fields: [{ label: "시간", type: "input-number", total: true, runningTotal: true }],
    });
  });

  test("허용된 항목만 고르고, null이면 모두", () => {
    const data = { "인적 사항": { 이름: "가" }, 봉사: [] };
    expect(pickArchive(data, new Set(["봉사"]))).toEqual({ 봉사: [] });
    expect(pickArchive(data, null)).toEqual(data);
  });

  test("파일 칸의 키를 찾는다", () => {
    const archive = { "인적 사항": { 이름: "가", 사진: { key: "a/archive/x.png", originalName: "x.png" } } };
    expect(archiveFileRefs(archive, formArchive)).toEqual([
      { label: "인적 사항", fieldLabel: "사진", key: "a/archive/x.png", originalName: "x.png" },
    ]);
  });
});
