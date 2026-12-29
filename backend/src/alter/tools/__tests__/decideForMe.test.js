import askUser from "../defs/askUser.tool.js";
import { pickTarget, targetAsk } from "../lib/targets.js";
import { DECIDE_FOR_ME_NO_ASK, DECIDE_FOR_ME_TEXT, decidesForMe } from "../../core/decideForMe.js";

// 이음오피스 아이디어 4: 묻는 카드의 "알아서 정해 줘". 그 답을 받은 턴은 다시 묻지 않는다.
describe("알아서 정해 줘", () => {
  test("맡기는 짧은 말만 알아본다", () => {
    expect(decidesForMe(DECIDE_FOR_ME_TEXT)).toBe(true);
    expect(decidesForMe("그냥 알아서 골라")).toBe(true);
    expect(decidesForMe("아무거나 해")).toBe(true);
    expect(decidesForMe("알아서 정해 주되 2학년 것으로 하고 강의계획서도 같이 바꿔 줘")).toBe(false);
    expect(decidesForMe("시간표 양식 복사해 줘")).toBe(false);
  });

  test("묻는 카드에 버튼을 켜고, 맡긴 턴에는 ask_user가 카드를 만들지 않는다", async () => {
    const args = { question: "어느 것인가요?", options: [{ label: "가" }, { label: "나" }] };
    const shown = await askUser.handler({ userMessage: "가정통신문 써 줘" }, args);
    expect(shown.ask.decideForMe).toBe(true);
    const again = await askUser.handler({ userMessage: DECIDE_FOR_ME_TEXT, decideForMe: true }, args);
    expect(again.ask).toBeUndefined();
    expect(again.error).toBe(DECIDE_FOR_ME_NO_ASK);
  });

  test("대상 고르기도 맡긴 턴에는 카드 대신 후보 글만 넘긴다", () => {
    const rows = [{ _id: "a".repeat(24), title: "1학기 시간표" }, { _id: "b".repeat(24), title: "2학기 시간표" }];
    const picked = pickTarget(rows, "시간표", { what: "양식", nameOf: (row) => row.title, idOf: (row) => row._id });
    expect(targetAsk({}, picked).decideForMe).toBe(true);
    expect(targetAsk({ decideForMe: true }, picked)).toBeNull();
    expect(picked.error).toContain("a".repeat(24));
  });
});
