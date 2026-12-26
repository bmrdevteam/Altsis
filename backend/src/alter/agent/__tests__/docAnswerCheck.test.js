import { jest } from "@jest/globals";
import { matchDocAnswer } from "../docAnswerCheck.js";

const draft = { kind: "document", title: "중1 미술 수업안", content: "| 단계 | 시간 |\n| 도입 | 5분 |\n| 전개 | 28분 |\n| 정리 | 12분 |\n- 수업 시간: 45분" };
const text = "수업안을 만들었습니다. 90분 기준으로 도입, 채색, 발표 순서로 짰습니다. 문서 카드에서 미리보기와 내려받기를 할 수 있습니다.";
const reply = (value) => async () => ({ text: value });

describe("답을 함께 나가는 문서와 대조하기(#2896)", () => {
  it("문서와 다른 값을 고친 답을 쓴다", async () => {
    const fixed = text.replace("90분", "45분");
    expect(await matchDocAnswer({ text, draft, generate: reply(fixed) })).toBe(fixed);
  });
  it("검사기가 물음의 이름표까지 옮긴 답에서는 이름표를 뗀다", async () => {
    const fixed = text.replace("90분", "45분");
    expect(await matchDocAnswer({ text, draft, generate: reply(`[답]\n${fixed}`) })).toBe(fixed);
    expect(await matchDocAnswer({ text, draft, generate: reply(`[답]\n${text}`) })).toBe(text);
  });
  it("OK, 근거 없는 값이 는 답, 크게 줄인 답, 모델 오류는 처음 답을 쓴다", async () => {
    for (const generate of [reply("OK"), reply(text.replace("90분", "50분")), reply("만들었습니다."), async () => { throw new Error("x"); }]) {
      expect(await matchDocAnswer({ text, draft, generate })).toBe(text);
    }
  });
  it("고친 턴에는 고치기 전 문서도 준다(#2847 11묶음)", async () => {
    const generate = jest.fn(reply("OK"));
    await matchDocAnswer({ text, draft, prior: "- 수업 시간: 50분", generate });
    expect(generate.mock.calls[0][0].messages[0].content).toContain("[앞 문서] 이번에 고치기 전\n- 수업 시간: 50분");
    await matchDocAnswer({ text, draft, generate });
    expect(generate.mock.calls[1][0].messages[0].content).not.toContain("[앞 문서]");
  });
  it("문서 초안이 아니거나 한 줄 답이면 모델을 부르지 않는다", async () => {
    const generate = jest.fn();
    await matchDocAnswer({ text, draft: { kind: "activity", description: "x" }, generate });
    await matchDocAnswer({ text: "만들었습니다.", draft, generate });
    expect(generate).not.toHaveBeenCalled();
  });
});
