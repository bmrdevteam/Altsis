import { alterStarState } from "./starState";

describe("alterStarState", () => {
  it("작업 중이 가장 우선", () => {
    expect(alterStarState({ isWorking: true, justAnswered: true })).toBe(
      "working"
    );
    expect(alterStarState({ isWorking: true, justAnswered: false })).toBe(
      "working"
    );
  });

  it("답변 직후면 answer", () => {
    expect(alterStarState({ isWorking: false, justAnswered: true })).toBe(
      "answer"
    );
  });

  it("그 외는 idle", () => {
    expect(alterStarState({ isWorking: false, justAnswered: false })).toBe(
      "idle"
    );
  });
});
