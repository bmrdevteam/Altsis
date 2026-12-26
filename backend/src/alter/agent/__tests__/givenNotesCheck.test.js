import { jest } from "@jest/globals";
import { matchGivenNotes } from "../givenNotesCheck.js";

const message = "행동 특성 초안 써 줘.\n- 가온: 아침마다 먼저 와서 화분에 물 줌. 지각 없음\n- 나린: 그림을 잘 그림. 말수가 적음";
const text = "**가온**\n아침마다 먼저 와서 화분을 옮기는 등 교실을 돌봄. 지각 없이 성실하게 생활함.\n\n**나린**\n그림을 잘 그리며 말수가 적은 편임. 차분하게 자기 일을 하는 학생임.";
const reply = (value) => async () => ({ text: value });

describe("적어 준 메모로 쓴 글을 메모와 대조하기", () => {
  it("메모와 다른 곳을 고친 답을 쓰고, 메모를 함께 준다", async () => {
    const fixed = text.replace("화분을 옮기는", "화분에 물을 주는");
    const generate = jest.fn(reply(`<answer>\n${fixed}\n</answer>`));
    expect(await matchGivenNotes({ text, message, generate })).toBe(fixed);
    expect(generate.mock.calls[0][0].messages[0].content).toContain("화분에 물 줌");
  });
  it("OK, 없던 수가 생긴 답, 크게 줄인 답, 모델 오류는 처음 답을 쓴다", async () => {
    for (const generate of [reply("OK"), reply(text.replace("아침마다", "30일 동안")), reply("고쳤습니다."), async () => { throw new Error("x"); }]) {
      expect(await matchGivenNotes({ text, message, generate })).toBe(text);
    }
  });
  it("메모를 적어 주지 않은 말이면 모델을 부르지 않는다", async () => {
    const generate = jest.fn();
    expect(await matchGivenNotes({ text, message: "내일 일정 알려 줘", generate })).toBe(text);
    expect(generate).not.toHaveBeenCalled();
  });
});
