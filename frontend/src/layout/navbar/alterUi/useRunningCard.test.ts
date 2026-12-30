import { waitForConfirmationResult } from "./confirmationApi";
import { runningCardId } from "./useRunningCard";

const row = (id: string, extra = {}) => ({ confirmation: { id, stage: "before_execute", status: "consumed", ...extra } });

describe("하는 중인 카드", () => {
  afterEach(() => jest.restoreAllMocks());

  it("이 창에서 누른 카드는 빼고 고른다", () => {
    const rows = [{}, row("a"), row("b", { unfinished: "running" as const })];
    expect(runningCardId(rows, new Set())).toBe("b");
    expect(runningCardId(rows, new Set(["b"]))).toBe("");
  });

  it("서버가 하는 중이면 횟수를 다 써도 기다렸다 결과가 나온 뒤에 끝난다", async () => {
    const answers = [...Array(4).fill(row("a", { unfinished: "running" })), row("a")];
    const fetched = jest.fn(async () => ({ ok: true, json: async () => ({ messages: [answers.shift()] }) }));
    (global as any).fetch = fetched;
    const card = await waitForConfirmationResult("c", "a", 2, 0);
    expect(fetched).toHaveBeenCalledTimes(5);
    expect(card?.unfinished).toBeUndefined();
  });

  it("창을 떠나면 그만 묻는다", async () => {
    const fetched = jest.fn();
    (global as any).fetch = fetched;
    expect(await waitForConfirmationResult("c", "a", 2, 0, () => true)).toBeNull();
    expect(fetched).not.toHaveBeenCalled();
  });
});
