import { formImageData, pickFormImage } from "./formImage";
import useEditorStore from "../store/useEditorStore";

const file = (type: string, bytes = 10) => new File([new Uint8Array(bytes)], "그림", { type });
const big = 3 * 1024 * 1024;

/** jsdom은 그림을 그리지 못해, 그린 크기와 형식만 적는 캔버스를 둔다. */
const drawWith = (alpha: number) => {
  const drawn: { width: number; height: number; type: string }[] = [];
  (globalThis as any).createImageBitmap = async () => ({ width: 4000, height: 3000, close: () => undefined });
  jest.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage: () => undefined,
    getImageData: () => ({ data: [0, 0, 0, alpha] }),
  } as any);
  jest.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (this: HTMLCanvasElement, type?: string) {
    drawn.push({ width: this.width, height: this.height, type: String(type) });
    return `data:${type}`;
  });
  return drawn;
};
afterEach(() => jest.restoreAllMocks());

it("작은 그림, 움직이는 그림, 벡터 그림은 받은 그대로 담는다", async () => {
  expect(await formImageData(file("image/png"))).toMatch(/^data:image\/png;base64,/);
  expect(await formImageData(file("image/gif", big))).toMatch(/^data:image\/gif;base64,/);
  expect(await formImageData(file("image/svg+xml", big))).toMatch(/^data:image\/svg/);
});

it("큰 사진은 긴 쪽 2000으로 줄여 담는다", async () => {
  const drawn = drawWith(255);
  await formImageData(file("image/jpeg", big));
  await formImageData(file("image/png", big));
  expect(drawn).toEqual([{ width: 2000, height: 1500, type: "image/jpeg" }, { width: 2000, height: 1500, type: "image/jpeg" }]);
});

it("투명한 곳이 있는 그림(도장)은 투명한 채로 둔다", async () => {
  const drawn = drawWith(0);
  await formImageData(file("image/png", big));
  expect(drawn[0].type).toBe("image/png");
});

it("읽지 못하는 그림이면 알리고, 고른 칸을 비운다", async () => {
  (globalThis as any).createImageBitmap = () => Promise.reject(new Error("no"));
  const input = { files: [file("image/heic")], value: "C:\\a.heic" } as unknown as HTMLInputElement;
  const put = jest.fn();
  await pickFormImage(input, put);
  expect(put).not.toHaveBeenCalled();
  expect(input.value).toBe("");
  expect(useEditorStore.getState().toast?.type).toBe("error");
});
