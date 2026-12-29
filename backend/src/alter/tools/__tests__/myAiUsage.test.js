import { asksMyAiUsage, loadMyAiUsageNote, myAiUsageNote } from "../lib/myAiUsage.js";

describe("오늘 내 Alt 사용량 턴 앞 사실(#1380)", () => {
  test("Alt 사용량·한도를 묻는 말만 고른다", () => {
    expect(asksMyAiUsage("오늘(12월 16일) 내 Alt 사용량이랑 일일 한도 대비 남은 양 계산해서 알려 줘.")).toBe(true);
    expect(asksMyAiUsage("알트 얼마나 썼어?")).toBe(true);
    expect(asksMyAiUsage("강의실 사용량 보여 줘")).toBe(false);
    expect(asksMyAiUsage("내일 일정 알려 줘")).toBe(false);
  });

  test("화면 상태와 같은 숫자로 남은 양까지 코드가 적는다", () => {
    const note = myAiUsageNote({ usedAlts: 92.14, requests: 7, limitEnabled: true, limitAlts: 10000, remainingAlts: 9907.86 });
    expect(note).toContain("92.1 Alt");
    expect(note).toContain("10,000 Alt");
    expect(note).toContain("9,908 Alt");
    expect(note).toContain("7일");
  });

  test("한도가 꺼져 있으면 남은 양이 없다고 적는다", () => {
    expect(myAiUsageNote({ usedAlts: 3, requests: 1, limitEnabled: false, limitAlts: null })).toContain("꺼져 있습니다");
  });

  test("묻지 않으면 읽지 않고, 읽기 실패는 7일 값으로 대신하지 말라고 적는다", async () => {
    const loadMyAiUsage = jest.fn(async () => ({ usedAlts: 1, requests: 1, limitEnabled: true, limitAlts: 10, remainingAlts: 9 }));
    const ctx = { academyId: "a", user: { _id: "u" }, deps: { loadMyAiUsage } };
    expect(await loadMyAiUsageNote(ctx, "수업 목록 보여 줘")).toBe("");
    expect(loadMyAiUsage).not.toHaveBeenCalled();
    expect(await loadMyAiUsageNote(ctx, "오늘 Alt 사용량은?")).toContain("남은 양: 9 Alt");
    const failing = { ...ctx, deps: { loadMyAiUsage: async () => { throw new Error("db"); } } };
    expect(await loadMyAiUsageNote(failing, "오늘 Alt 사용량은?")).toContain("읽지 못했습니다");
  });
});
