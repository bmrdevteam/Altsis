import { buildActivityEvidence } from "../../src/services/courseActivityEvidence.js";
import { describeSkippedStudents } from "../../src/services/aiSkills.js";

const board = { _id: "b1", name: "2학년 과학" };
const quiz = {
  _id: "f1",
  board: "b1",
  title: "광합성 퀴즈",
  settings: { quizMode: true },
  fields: [
    { _id: "q1", label: "광합성 장소", type: "radio", options: ["엽록체", "핵"], correctAnswer: "엽록체", points: 5 },
    { _id: "q2", label: "산소는?", type: "radio", options: ["생성", "소비"], correctAnswer: "생성", points: 5 },
  ],
};
const report = {
  _id: "f2",
  board: "b1",
  title: "실험 보고서",
  settings: { assessmentMode: true },
  fields: [
    { _id: "t1", label: "실험 결론", type: "textarea", gradingMethod: "manual_score", points: 20 },
    { _id: "o1", label: "교사 메모", type: "textarea", permission: "owner" },
  ],
};
const notice = { _id: "f3", board: "b1", title: "안내", fields: [{ _id: "c1", label: "공지", type: "content" }] };

const row = (form, who, data, at = "2026-12-10T01:00:00Z") => ({
  form,
  _respondentId: who,
  _respondentName: who,
  data,
  _submittedAt: at,
});

describe("수업 활동 결과를 평가 근거로", () => {
  const rows = [
    row("f1", "s1", { q1: "엽록체", q2: "소비" }),
    row("f2", "s1", {
      t1: "빛의 세기가 셀수록 기포 수가 늘었으므로 광합성 속도가 빨라진다.",
      o1: "교사만 보는 메모",
      _assessment: { final: { status: "finalized", score: 17, max: 20, comment: "변인 통제가 정확함" }, byField: {} },
    }, "2026-12-11T02:00:00Z"),
    row("f1", "s2", { q1: "엽록체", q2: "생성" }),
    row("f3", "s3", {}),
    { ...row("f2", "s3", { t1: "초안" }), isDraft: true },
  ];

  it("학생별로 퀴즈·평가 점수, 교사 코멘트, 서술 답을 코드가 센 사실 줄로 만든다", () => {
    const { byStudent, activities } = buildActivityEvidence({ forms: [quiz, report, notice], boards: [board], rows });
    expect(activities).toBe(2);
    const s1 = byStudent.get("s1");
    // 최근 활동이 먼저.
    expect(s1[0]).toBe(
      "「2학년 과학/실험 보고서」 제출 12/11 · 평가 17/20점(확정) · 교사 코멘트: 변인 통제가 정확함 · 학생 답: 빛의 세기가 셀수록 기포 수가 늘었으므로 광합성 속도가 빨라진다."
    );
    expect(s1[1]).toBe("「2학년 과학/광합성 퀴즈」 제출 12/10 · 퀴즈 5/10점");
    // 교사 전용 문항은 학생 답으로 넘기지 않는다.
    expect(s1.join(" ")).not.toContain("교사만 보는 메모");
    expect(byStudent.get("s2")).toEqual(["「2학년 과학/광합성 퀴즈」 제출 12/10 · 퀴즈 10/10점", "내지 않은 활동: 실험 보고서"]);
  });

  it("학생 답 문항이 없는 활동과 미제출 초안은 근거로 세지 않는다", () => {
    const { byStudent } = buildActivityEvidence({ forms: [quiz, report, notice], boards: [board], rows });
    expect(byStudent.has("s3")).toBe(false);
  });

  it("제출만 남은 활동(체크 서약 등)뿐인 학생은 근거가 없다. 근거가 있는 학생에게는 맥락으로 붙인다", () => {
    const pledge = {
      _id: "f4",
      board: "b1",
      title: "실험실 안전 서약",
      fields: [{ _id: "k1", label: "서약합니다", type: "checkbox", options: ["예"] }],
    };
    const both = [
      row("f4", "s5", { k1: ["예"] }),
      row("f4", "s6", { k1: ["예"] }),
      row("f1", "s6", { q1: "엽록체", q2: "생성" }, "2026-12-09T01:00:00Z"),
    ];
    const { byStudent, activities } = buildActivityEvidence({ forms: [quiz, pledge], boards: [board], rows: both });
    expect(activities).toBe(2);
    expect(byStudent.has("s5")).toBe(false);
    expect(byStudent.get("s6")).toEqual([
      "「2학년 과학/실험실 안전 서약」 제출 12/10",
      "「2학년 과학/광합성 퀴즈」 제출 12/9 · 퀴즈 10/10점",
    ]);
  });

  it("고른 학생만 보고, 여러 번 낸 활동은 횟수와 평균으로 줄인다", () => {
    const again = [
      row("f1", "s1", { q1: "엽록체", q2: "생성" }, "2026-12-01T01:00:00Z"),
      row("f1", "s1", { q1: "핵", q2: "생성" }, "2026-12-08T01:00:00Z"),
      row("f1", "s2", { q1: "엽록체", q2: "생성" }),
    ];
    const { byStudent } = buildActivityEvidence({ forms: [quiz], boards: [board], rows: again, studentIds: ["s1"] });
    expect([...byStudent.keys()]).toEqual(["s1"]);
    expect(byStudent.get("s1")).toEqual(["「2학년 과학/광합성 퀴즈」 2회 제출, 마지막 12/8 · 퀴즈 평균 7.5/10점"]);
  });

  it("활동을 근거로 읽었으면 건너뛴 학생에게 활동을 낸 것이 없다고 말한다", () => {
    expect(describeSkippedStudents([{ studentName: "홍길동03" }], [], { activities: 2 })).toBe(
      "홍길동03 학생은 이 수업 보드 활동에 점수·코멘트·서술 답이 남은 결과가 없어 초안을 쓰지 않고 비워 두었습니다."
    );
    expect(describeSkippedStudents([{ studentName: "홍길동03" }], ["자기평가"], { activities: 2 })).toBe(
      "홍길동03 학생은 참고할 기록(자기평가)이 비어 있고 이 수업 보드 활동에도 점수·코멘트·서술 답이 남은 결과가 없어 초안을 쓰지 않고 비워 두었습니다."
    );
  });
});
