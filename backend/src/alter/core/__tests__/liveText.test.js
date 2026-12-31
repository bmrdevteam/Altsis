import { createLiveText, settledText } from "../liveText.js";

const run = (chunks, opts = {}) => {
  const out = [];
  const live = createLiveText({ send: (text) => out.push(text), ...opts });
  chunks.forEach(live.push);
  return { out, all: out.join(""), sent: live.sent() };
};

describe("쓰는 중인 답에서 내보낼 글", () => {
  test("낱말이 끝난 곳까지만 내보낸다", () => {
    expect(settledText("오늘은 회의")).toBe("오늘은");
    expect(settledText("오늘은")).toBe("");
    expect(run(["오늘", "은 회", "의가 두", " 개예요."]).out).toEqual(["오늘은", " 회의가", " 두"]);
  });

  test("추천 줄은 덜 온 것도 비치지 않는다", () => {
    for (const tail of ["<", "<n", "<nex", "<next", "<next>다음 주 일정", "<next>다음</next>"]) expect(settledText(`답이에요. ${tail}`)).toBe("답이에요.");
    expect(settledText("a <b 는 부등호 ")).toBe("a <b 는 부등호");
  });

  test("띄어 쓴 번호는 다 올 때까지 붙잡는다", () => {
    expect(settledText("번호는 900101 1234567 이에요. 더")).toBe("번호는 900101 1234567 이에요.");
    expect(settledText("번호는 900101 12")).toBe("번호는");
    const mask = (text) => text.replace(/\d{6}[\s-]\d{7}/g, "[가림]");
    expect(run(["번호는 900101 ", "1234567 ", "입니다. "], { clean: mask }).all).not.toMatch(/\d/);
  });

  test("손질이 이미 보낸 글을 바꾸면 더 보내지 않는다", () => {
    const clean = (text) => (text.includes("셋") ? text.replace("하나", "일") : text);
    expect(run(["하나 ", "둘 ", "셋 ", "넷 "], { clean }).all).toBe("하나 둘");
  });

  test("넘김 표시가 오면 멈춘다", () => {
    const { all } = run(["[[에이전", "트]]", " 일정을 찾아 주세요 "], { stopAt: "[[에이전트]]" });
    expect(all).toBe("");
  });
});
