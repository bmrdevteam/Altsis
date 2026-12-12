import { activityProgressLine, asksCourseProgress, courseProgressNote, loadCourseProgressNote } from "../lib/courseProgress.js";

const quiz = {
  _id: "f1",
  title: "광합성 퀴즈",
  createdAt: "2026-12-10T01:00:00Z",
  settings: { quizMode: true },
  fields: [
    { _id: "q1", label: "광합성이 일어나는 곳", type: "radio", options: ["엽록체", "핵"], correctAnswer: "엽록체", points: 5 },
    { _id: "q2", label: "광합성에서 나오는 기체", type: "radio", options: ["산소", "이산화탄소"], correctAnswer: "산소", points: 5 },
    { _id: "o1", label: "교사 메모", type: "textarea", permission: "owner" },
  ],
};
const rows = [
  { _respondent: "u1", data: { q1: "엽록체", q2: "이산화탄소" } },
  { _respondent: "u2", data: { q1: "엽록체", q2: "산소" } },
  { _respondent: "u3", data: { q1: "엽록체", q2: "이산화탄소" } },
];

describe("다음 차시 자료의 진도 사실", () => {
  it("이어 쓰는 수업 자료 요청과 진도 질문만 고른다", () => {
    expect(asksCourseProgress("다음 2학년 과학 수업 지도안 써서 수업 보드에 올려 줘. 지난 시간에 이어서")).toBe(true);
    expect(asksCourseProgress("과학 다음 차시 수업 계획안 만들어 줘")).toBe(true);
    expect(asksCourseProgress("2학년 과학 진도 어디까지 나갔지?")).toBe(true);
    expect(asksCourseProgress("광합성 지도안 써 줘")).toBe(false);
    expect(asksCourseProgress("다음 시간 회의 일정 알려 줘")).toBe(false);
  });

  it("활동 한 줄에 제출 수, 퀴즈 평균, 가장 많이 틀린 문항 이름을 코드가 센다", () => {
    expect(activityProgressLine({ form: quiz, rows, enrolled: 16 })).toBe(
      "12/10 「광합성 퀴즈」 · 제출 3/16명 · 퀴즈 평균 6.7/10점 · 가장 많이 틀린 문항 「광합성에서 나오는 기체」(맞힌 사람 1/3) · 문항: 광합성이 일어나는 곳 / 광합성에서 나오는 기체"
    );
  });

  it("진도 글은 계획서·활동·글·기록을 모으고, 다 비면 지어내지 말라고 한다", () => {
    const note = courseProgressNote({
      title: "2학년 과학",
      plan: "단원: 광합성과 호흡",
      activities: ["12/10 「광합성 퀴즈」 · 제출 3/16명"],
      posts: [{ title: "광합성 실험 안내", createdAt: "2026-12-09T01:00:00Z", text: "빛의 세기를 바꿔 기포 수를 셉니다." }],
      records: ["- (활동 기록) 학교 화단에서 잎 색을 관찰함"],
    });
    expect(note).toContain("- 수업계획서: 단원: 광합성과 호흡");
    expect(note).toContain("- 수업 보드 최근 활동(새 것부터): 12/10 「광합성 퀴즈」 · 제출 3/16명");
    expect(note).toContain("- 수업 보드 최근 글(새 것부터): 12/9 「광합성 실험 안내」 빛의 세기를 바꿔 기포 수를 셉니다.");
    expect(note).toContain("- 평가 표의 수업 활동 기록: (활동 기록) 학교 화단에서 잎 색을 관찰함");
    expect(courseProgressNote({ title: "2학년 과학" })).toContain("지난 시간 내용을 지어내지 마세요");
  });

  it("이어 쓰기가 아니면 읽지 않고, 학교 정보가 없으면 비운다", async () => {
    let called = 0;
    const ctx = { academyId: "a", school: { _id: "s" }, seasonId: "x", user: { _id: "u" }, loadCourseProgress: async () => (called++, { note: "N", step: "", records: [] }) };
    expect((await loadCourseProgressNote(ctx, "광합성 지도안 써 줘")).note).toBe("");
    expect((await loadCourseProgressNote(ctx, "과학 다음 차시 지도안 써 줘")).note).toBe("N");
    expect(called).toBe(1);
    expect((await loadCourseProgressNote({}, "과학 다음 차시 지도안 써 줘")).note).toBe("");
  });
});
