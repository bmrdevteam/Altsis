import { otherWorkNote } from "../otherWork.js";

describe("화면 갈래 도구가 못 찾을 때 말이 연 업무로 돌려보내기(#1976)", () => {
  const archive = { pageType: "archive" };
  it("기록 화면에서 수업 지우기는 수업 운영 도구로 찾게 한다", () => {
    const note = otherWorkNote({ userMessage: "「[피클 시험] 62R 수업」을 삭제해 줘.", pageContext: archive }, "record");
    expect(note).toContain("「수업 운영」");
    expect(note).toContain("manage_course");
  });
  it("말이 화면 갈래만 말하면 붙이지 않는다", () => {
    expect(otherWorkNote({ userMessage: "기록 양식에서 「독서」 항목 지워 줘", pageContext: archive }, "record")).toBe("");
  });
});
