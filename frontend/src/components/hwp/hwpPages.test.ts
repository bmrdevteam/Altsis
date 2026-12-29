import { openHwp, paperOf, plainFonts } from "./hwpPages";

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
  answer = ({ bytes, page }) => (bytes ? { result: { count: 3, text: "가\r\n나\r\n" } } : page === 1 ? { error: "bad" } : { result: `쪽 ${page}` });
  const pages = await openHwp(new ArrayBuffer(1));
  expect(pages.count).toBe(3);
  expect(pages.text).toBe("가\n나");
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
it("종이의 크기는 SVG에서 읽고, 없으면 A4로 본다", () => {
  expect(paperOf('<svg viewBox="0 0 200 100">')).toEqual({ width: 200, height: 100 });
  expect(paperOf("<svg>")).toEqual({ width: 794, height: 1123 });
});

it("숫자가 이모지 꼴로 그려지지 않게 이모지 글꼴은 뺀다", () => {
  const text = (fonts: string) => `<text font-family="&apos;함초롬바탕&apos;,&apos;Batang&apos;,${fonts}serif">2026</text>`;
  expect(plainFonts(text("&apos;Segoe UI Emoji&apos;,&apos;Noto Emoji&apos;,&apos;Noto Color Emoji&apos;,"))).toBe(text(""));
  expect(plainFonts("'D2Coding','Noto Color Emoji',monospace")).toBe("'D2Coding',monospace");
  expect(plainFonts("'Noto Color Emoji' 글꼴")).toBe("'Noto Color Emoji' 글꼴");
});
