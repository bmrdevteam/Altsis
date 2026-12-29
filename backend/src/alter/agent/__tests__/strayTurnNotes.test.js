import { workFlowNote } from "../../skills/work/index.js";
import { perWhomNote } from "../../routing/rules/perWhom.js";
import { asksToGrade } from "../../routing/rules/grading.js";
import { requiredReads } from "../requiredReads.js";

describe("문서를 부탁한 말에 다른 일의 안내가 끼지 않는다(2026-12-29 chain)", () => {
  it("문서·문항을 쓰는 말에는 보드 글·활동 흐름을 싣지 않는다", () => {
    expect(workFlowNote([], "이걸로 학부모 안내문도 써 줘", [], null, { writesDoc: true })).toBe("");
    expect(workFlowNote([], "위도와 경도 문항 5개 만들어 줘. 정답과 해설도.", [], null)).toBe("");
    expect(workFlowNote([], "이걸로 활동지 만들어 줘", [], null)).toBe("");
  });

  it("보드·활동을 말했거나 그 화면이면 그대로 싣는다", () => {
    expect(workFlowNote([], "보드에 안내문 써 줘", [], null, { writesDoc: true })).toContain("보드 글·댓글");
    expect(workFlowNote([], "광합성 퀴즈 3번 문항 배점 바꿔 줘", [], null)).toContain("활동:");
    expect(workFlowNote([], "3번 문항 배점 바꿔 줘", [], { boardId: "b1" })).toContain("활동:");
  });

  it("앞에서 붙여 준 답을 다시 채점하는 말은 학교 활동 채점이 아니다(ch-23a)", () => {
    const tools = { toolNames: ["grade_responses"] };
    expect(requiredReads({ message: "기준을 바꿀게. 다시 채점해 줘.", given: true, ...tools })).toEqual([]);
    expect(requiredReads({ message: "광합성 퀴즈 채점해 줘", given: true, ...tools })[0].tool).toBe("grade_responses");
    expect(requiredReads({ message: "서술형 채점해 줘", ...tools })[0].tool).toBe("grade_responses");
    expect(asksToGrade("채점할 때 쓸 표를 시트로 만들어 줘")).toBe(false);
  });

  it("뒤에 바뀐 수를 정해진 기준이라고 하지 않는다(ch-08d)", () => {
    const note = perWhomNote({ message: "안내문 써 줘", sources: ["처음엔 한 집에 10권까지 → 자리가 좁아 5권으로 확정"] });
    expect(note).toContain("한 집에 10권」(이 수는 뒤에 바뀐 옛 값)");
  });
});
