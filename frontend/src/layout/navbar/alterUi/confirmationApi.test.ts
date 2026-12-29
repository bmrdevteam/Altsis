import { redeemConfirmation, waitForConfirmationResult } from "./confirmationApi";
import { pickCardChoice, usableChoice } from "./cardChoice";

const reply = (messages: unknown[]) => ({ ok: true, json: async () => ({ messages }) });

describe("waitForConfirmationResult", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  test("returns the spent card with the screens to reload once the record shows it done", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValueOnce(reply([{ confirmation: { id: "card-1", stage: "before_execute", status: "pending" } }]))
      .mockResolvedValueOnce(reply([{ confirmation: { id: "card-1", stage: "before_execute", status: "consumed", refresh: "boards" } }]));
    global.fetch = fetchMock as unknown as typeof fetch;
    const card = await waitForConfirmationResult("conv-1", "card-1", 3, 0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(card?.status).toBe("consumed");
    expect(card?.refresh).toBe("boards");
  });

  test("gives up with null when the card never settles", async () => {
    global.fetch = jest.fn().mockResolvedValue(reply([{ confirmation: { id: "card-1", status: "pending" } }])) as unknown as typeof fetch;
    expect(await waitForConfirmationResult("conv-1", "card-1", 2, 0)).toBeNull();
  });
});

describe("카드에서 고른 공개 범위", () => {
  const realFetch = global.fetch;
  afterEach(() => {
    global.fetch = realFetch;
  });

  test("확인을 누를 때만 고른 보기를 보낸다", async () => {
    const fetchMock = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    global.fetch = fetchMock as unknown as typeof fetch;
    await redeemConfirmation("card-9", "proceed", "s1");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ action: "proceed", seasonId: "s1" });
    pickCardChoice("card-9", "board");
    await redeemConfirmation("card-9", "proceed", "s1");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ action: "proceed", seasonId: "s1", choice: "board" });
    await redeemConfirmation("card-9", "cancel", "s1");
    expect(JSON.parse(fetchMock.mock.calls[2][1].body)).toEqual({ action: "cancel", seasonId: "s1" });
  });

  test("보기가 둘 이상인 칸만 그린다", () => {
    expect(usableChoice({ field: "publish", label: "공개 범위", value: "private", options: [{ key: "private", label: "나만" }] })).toBeNull();
    expect(usableChoice(null)).toBeNull();
    expect(usableChoice({ field: "publish", label: "공개 범위", value: "private", options: [{ key: "private", label: "나만" }, { key: "board", label: "모두" }] })?.options).toHaveLength(2);
  });
});
