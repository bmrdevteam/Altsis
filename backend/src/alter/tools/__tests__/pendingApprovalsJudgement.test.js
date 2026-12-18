import { judgementNote, waitingOnTeachersFollowUp, waitingOnTeachersNote } from "../defs/getPendingApprovals.tool.js";

const items = [
  { source: "board", form: "교외 체험학습 신청", respondent: "고바다" },
  { source: "board", form: "교외 체험학습 신청", respondent: "류나무" },
  { source: "board", form: "물품 구입 기안", respondent: "이서진" },
  { source: "course", classTitle: "2학년 과학" },
];

describe("결재 판단을 물으면 신청 내용을 읽을 길을 준다(2026-12-12 하루 평가: 내용 없이 되묻고 끝남)", () => {
  test("판단을 물으면 양식 이름으로 read_form_responses를 가리킨다", () => {
    const note = judgementNote(items, "결재 기다리는 거 있지? 승인해도 되는지 봐 줘");
    expect(note).toContain("read_form_responses(activity: 「교외 체험학습 신청」, 「물품 구입 기안」)");
    expect(note).toContain("승인은 사용자가 결재 화면에서 합니다");
  });

  test("건수만 물으면 붙이지 않는다", () => {
    expect(judgementNote(items, "결재 대기 몇 건이야?")).toBe("");
    expect(judgementNote([{ source: "course", classTitle: "과학" }], "승인해도 돼?")).toBe("");
  });
});

describe("내가 개설한 수업의 미승인은 담당 교사 확인을 기다린다(#705)", () => {
  test("담당 교사 확인 대기만 있으면 대신 승인할 수 없다고 알리고 화면 자료로 점검하게 한다", () => {
    const waiting = [
      { kind: "confirmPending", syllabusId: "a", syllabusTitle: "1학년 국어" },
      { kind: "confirmPending", syllabusId: "b", syllabusTitle: "2학년 체육" },
    ];
    const note = waitingOnTeachersNote(waiting);
    expect(note).toContain("내가 개설한 수업 2개(「1학년 국어」, 「2학년 체육」)");
    expect(note).toContain("대신 승인할 수 없습니다");
    // 점검할 도구는 모델에게만 주는 followUp에 있다(summary에는 도구 이름이 없다).
    expect(note).not.toContain("get_current_screen");
    expect(waitingOnTeachersFollowUp(waiting)).toContain("get_current_screen");
  });

  test("내 확인이 남은 수업(approve)은 빼고, 없으면 빈 말", () => {
    expect(
      waitingOnTeachersNote([
        { kind: "approve", syllabusId: "a", syllabusTitle: "1학년 국어" },
        { kind: "confirmPending", syllabusId: "a", syllabusTitle: "1학년 국어" },
      ])
    ).toBe("");
    expect(waitingOnTeachersNote([])).toBe("");
  });
});
