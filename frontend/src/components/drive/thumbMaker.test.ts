import { TDriveItem } from "types/drive";
import { canMakeThumb, thumbMaker } from "./thumbMaker";

const mockDraw = jest.fn();
const mockSend = jest.fn();
jest.mock("./file/thumbs", () => ({ drawItem: (item: unknown) => mockDraw(item) }));
jest.mock("./file/imageThumb", () => ({
  isPicture: (name: string) => name.endsWith(".png"),
  sendThumb: (...args: unknown[]) => mockSend(...args),
}));

const file = (id: string, ext: string, extra: Partial<TDriveItem> = {}) =>
  ({ id, version: "v1", kind: "file", name: `${id}.${ext}`, ext, size: 100, can: { change: true, edit: true }, ...extra }) as TDriveItem;
const canvas = { toDataURL: () => "data:image/jpeg;base64,x" };
const settle = () => new Promise((resolve) => { setTimeout(resolve, 0); });

beforeEach(() => {
  mockDraw.mockReset().mockResolvedValue(canvas);
  mockSend.mockReset().mockResolvedValue(undefined);
});

it("그릴 수 있는 형식만, 비었거나 너무 큰 파일은 빼고 만든다", () => {
  ["html", "md", "docx", "hwp", "csv", "xlsx", "pptx", "pdf", "png"].forEach((ext) => expect(canMakeThumb(file("a", ext))).toBe(true));
  expect(canMakeThumb(file("a", "zip"))).toBe(false);
  expect(canMakeThumb(file("a", "md", { size: 0 }))).toBe(false);
  expect(canMakeThumb(file("a", "pdf", { size: 30 * 1024 * 1024 }))).toBe(false);
});

it("고칠 수 있는 사람이 만든 것만 서버에 둔다", async () => {
  const mine = file("mine", "md");
  const readOnly = file("other", "md", { can: { change: false, edit: false } });
  thumbMaker.want(mine);
  thumbMaker.want(readOnly);
  await settle();
  await settle();
  expect(thumbMaker.read(mine)).toBe("data:image/jpeg;base64,x");
  expect(thumbMaker.read(readOnly)).toBe("data:image/jpeg;base64,x");
  expect(mockSend.mock.calls.map(([item]) => (item as TDriveItem).id)).toEqual(["mine"]);
});

it("한 번에 하나씩 만들고, 화면에서 벗어난 것은 만들지 않는다", async () => {
  let done: (value: unknown) => void = () => {};
  mockDraw.mockImplementationOnce(() => new Promise((resolve) => { done = resolve; }));
  thumbMaker.want(file("one", "md"));
  thumbMaker.want(file("gone", "md"));
  await settle();
  expect(mockDraw).toHaveBeenCalledTimes(1);
  thumbMaker.drop(file("gone", "md"));
  done(canvas);
  await settle();
  expect(mockDraw).toHaveBeenCalledTimes(1);
});

it("그리지 못한 파일은 다시 만들지 않는다", async () => {
  const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
  mockDraw.mockRejectedValue(new Error("깨진 파일"));
  const broken = file("broken", "pdf");
  thumbMaker.want(broken);
  await settle();
  thumbMaker.want(broken);
  await settle();
  expect(mockDraw).toHaveBeenCalledTimes(1);
  expect(thumbMaker.read(broken)).toBe("");
  warn.mockRestore();
});
