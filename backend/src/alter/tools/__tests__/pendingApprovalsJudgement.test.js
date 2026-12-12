import { judgementNote } from "../defs/getPendingApprovals.tool.js";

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
