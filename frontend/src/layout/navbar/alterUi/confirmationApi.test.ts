import { waitForConfirmationResult } from "./confirmationApi";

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
