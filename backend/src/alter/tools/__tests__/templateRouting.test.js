/** 템플릿 도구를 싣는 때와, 템플릿을 말했을 때 초안 스킬이 가로채지 않는지 본다(#2778). */
import { routeTurn, workDepsOf } from "../../routing/routeTurn.js";
import { notForNote } from "../../routing/rules/notFor.js";
import { spokenWorkSkills } from "../../skills/work/index.js";
import findTemplates from "../defs/findTemplates.tool.js";
import useTemplate from "../defs/useTemplate.tool.js";

const loads = (message, more = {}) => {
  const deps = workDepsOf(routeTurn({ message, ...more }));
  return [findTemplates.include(deps), useTemplate.include(deps)];
};

describe("템플릿 도구를 싣는 때", () => {
  test.each(["우리 학교 품의서 템플릿으로 써 줘", "저장된 템플릿 뭐 있어?", "신청서 템플릿으로 활동 만들어 줘"])("「%s」에는 싣는다", (message) => {
    expect(loads(message)).toEqual([true, true]);
  });

  test("템플릿을 말하지 않은 턴에는 싣지 않는다(고정 비용이 늘지 않게)", () => {
    expect(loads("안내문 게시판에 올려 줘")).toEqual([false, false]);
    expect(loads("이 활동 공개해 줘", { pageContext: { pageType: "activity", formId: "f1", boardId: "b1" } })).toEqual([false, false]);
    expect([findTemplates.include({}), useTemplate.include()]).toEqual([false, false]);
  });
});

describe("초안 스킬로 바로 넘기지 않는다", () => {
  test.each(["기안 템플릿으로 조퇴 기안 써 줘", "활동 템플릿으로 도서 신청 활동 만들어 줘"])("「%s」", (message) => {
    expect(routeTurn({ message })).toMatchObject({ skill: null, intent: null });
  });

  test("템플릿을 말하지 않은 기안과, 응답 화면에서 한 말은 전과 같다", () => {
    expect(routeTurn({ message: "조퇴 기안 써 줘" }).intent).toBe("form-response-draft");
    expect(routeTurn({ message: "기안 템플릿으로 조퇴 기안 써 줘", pageContext: { pageType: "form-response", formId: "f1" } }).intent).toBe("form-response-draft");
  });
});

test("템플릿 저장·삭제는 하지 않는 일로 알린다", () => {
  const asked = "이 문서 템플릿으로 저장해 줘";
  const skill = spokenWorkSkills(asked).find((one) => one.id === "template");
  expect(notForNote([skill], asked)).toContain("템플릿으로 저장");
  expect(notForNote([skill], "품의서 템플릿으로 써 줘")).toBe("");
});
