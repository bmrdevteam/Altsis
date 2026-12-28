import { openHwp, ratioOf } from "./hwpPages";

type TMessage = { id: number; bytes?: ArrayBuffer; page?: number };
let answer: (message: TMessage) => object | null;
const terminate = jest.fn();
class FakeWorker {
  onmessage: (event: { data: object }) => void = () => {};
  onerror = () => {};
  terminate = terminate;
  postMessage(message: TMessage) {
    const data = answer(message);
    if (data) Promise.resolve().then(() => this.onmessage({ data: { id: message.id, ...data } }));
  }
}
beforeEach(() => {
  terminate.mockClear();
  (globalThis as { Worker: unknown }).Worker = FakeWorker;
});
afterEach(() => jest.useRealTimers());

it("쪽 수를 알고, 부탁한 쪽을 받는다. 한 쪽이 잘못돼도 다른 쪽은 그린다", async () => {
  answer = ({ bytes, page }) => (bytes ? { result: 3 } : page === 1 ? { error: "bad" } : { result: `쪽 ${page}` });
  const pages = await openHwp(new ArrayBuffer(1));
  expect(pages.count).toBe(3);
  await expect(pages.draw(1)).rejects.toThrow("bad");
  expect(await pages.draw(2)).toBe("쪽 2");
  pages.close();
  expect(terminate).toHaveBeenCalled();
});
it("열지 못하거나 답이 없으면 일꾼을 끝낸다", async () => {
  answer = () => ({ error: "locked" });
  await expect(openHwp(new ArrayBuffer(1))).rejects.toThrow("locked");
  expect(terminate).toHaveBeenCalledTimes(1);
  jest.useFakeTimers();
  answer = () => null;
  const opening = openHwp(new ArrayBuffer(1));
  jest.advanceTimersByTime(60_000);
  await expect(opening).rejects.toThrow("HWP_TIMEOUT");
  expect(terminate).toHaveBeenCalled();
});
it("쪽의 가로세로는 SVG에서 읽는다", () => {
  expect(ratioOf('<svg viewBox="0 0 200 100">')).toBe(0.5);
  expect(ratioOf("<svg>")).toBeCloseTo(1.414, 2);
});
