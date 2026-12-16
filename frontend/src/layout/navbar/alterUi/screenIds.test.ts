import { screenIds } from "./screenIds";

describe("에이전트 턴에 싣는 화면 id (#1261)", () => {
  test("보드 화면의 보드 id·이름을 싣는다", () => {
    expect(screenIds({ boardId: "b1", boardName: "Altsis 개발팀" })).toEqual({ boardId: "b1", boardName: "Altsis 개발팀" });
  });

  test("빈 값과 화면 없음은 싣지 않는다", () => {
    expect(screenIds({ boardId: "", formId: "f1" })).toEqual({ formId: "f1" });
    expect(screenIds(null)).toEqual({});
  });
});
