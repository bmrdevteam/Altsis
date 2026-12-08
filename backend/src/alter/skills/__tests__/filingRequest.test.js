import useSkill, { FILING_GUIDE } from "../../tools/defs/useSkill.tool.js";
import { isFilingRequest, matchDispatchIntent } from "../intent.js";

describe("신청서·기안 작성 요청", () => {
  it("이미 있는 양식에 낼 글을 쓰는 요청을 알아본다", () => {
    expect(isFilingRequest("오늘 조퇴 기안을 써주세요")).toBe(true);
    expect(isFilingRequest("결석 신청서 작성해 줘")).toBe(true);
    expect(isFilingRequest("조퇴 신청서 양식을 새로 만들어 줘")).toBe(false);
    expect(isFilingRequest("시간표 양식을 만들어줘")).toBe(false);
    expect(matchDispatchIntent("오늘 조퇴 기안을 써주세요")).toBeNull();
  });

  it("모델이 form-draft를 골라도 새 양식 초안을 만들지 않는다", async () => {
    const dispatch = jest.fn();
    const ctx = { message: "오늘 조퇴 기안을 써주세요", skillGate: { dispatch }, academyId: "a" };
    const out = await useSkill.handler(ctx, { skillId: "form-draft", request: "조퇴 기안" });
    expect(out.summary).toBe(FILING_GUIDE);
    expect(out.draft).toBeUndefined();
    expect(out.confirmation).toBeUndefined();
  });
});
