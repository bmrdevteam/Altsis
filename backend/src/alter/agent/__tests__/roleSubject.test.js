/**
 * Alter는 수업을 맡지 않는다(2026-12-11 하루 평가 8번: "제가 맡은 창의융합 프로젝트").
 */
import { userAsSubject } from "../outputCheck.js";

describe("수업을 맡은 주어", () => {
  test("Alter가 수업을 맡은 것처럼 말하지 않음", () => {
    expect(userAsSubject("화 5·6교시는 제가 맡은 창의융합 프로젝트라 어렵습니다.")).toBe(
      "화 5·6교시는 선생님이 맡은 창의융합 프로젝트라 어렵습니다."
    );
    expect(userAsSubject("목요일 3교시에는 제 수업이 없습니다.")).toBe("목요일 3교시에는 선생님의 수업이 없습니다.");
    expect(userAsSubject("제가 수업 자료를 찾아봤어요.")).toBe("제가 수업 자료를 찾아봤어요.");
  });
});
