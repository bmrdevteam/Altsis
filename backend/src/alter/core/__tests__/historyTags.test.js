import { DROPPED_HEAD, UNANSWERED_NOTE, closeUnanswered } from "../historyTags.js";

const ask = (content) => ({ role: "user", content });
const answer = (content) => ({ role: "assistant", content });
const note = answer(UNANSWERED_NOTE);

describe("답 없이 넘어간 말", () => {
  test("쓰기 전에 멈춘 말은 남기고 답 자리를 채워 이번 말과 합쳐지지 않게 한다", () => {
    expect(closeUnanswered([ask("가정통신문 초안 써 줘")])).toEqual([ask("가정통신문 초안 써 줘"), note]);
    expect(closeUnanswered([ask("하나"), ask("둘"), answer("답")])).toEqual([ask("하나"), note, ask("둘"), answer("답")]);
  });

  test("답이 있는 기록과 빈 기록은 그대로 둔다", () => {
    const rows = [ask("하나"), answer("답"), ask("둘"), answer("쓰던 글\n[사용자가 여기서 멈춤]")];
    expect(closeUnanswered(rows)).toEqual(rows);
    expect(closeUnanswered(null)).toEqual([]);
  });

  test("앞쪽 말이 빠졌다는 안내 줄은 답을 기다리는 말이 아니다", () => {
    const dropped = ask(`${DROPPED_HEAD} 3개는 기록에 넣지 못했습니다.]`);
    expect(closeUnanswered([dropped, ask("하나"), answer("답")])).toEqual([dropped, ask("하나"), answer("답")]);
  });
});
