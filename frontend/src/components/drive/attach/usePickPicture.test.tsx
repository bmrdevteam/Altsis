import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { namesOf } from "./attachFiles";
import usePickPicture from "./usePickPicture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mockEnabled = true;
let mockWish: { accepts: (name: string) => boolean; boardId?: string; onFiles: (files: File[]) => void };
jest.mock("../useDriveEnabled", () => ({ __esModule: true, default: () => mockEnabled }));
jest.mock("./AttachDialog", () => ({
  __esModule: true,
  default: (wish: typeof mockWish) => {
    mockWish = wish;
    return <p>자료 고르는 창</p>;
  },
}));

const onPicture = jest.fn();
const Tool = () => {
  const picture = usePickPicture(onPicture);
  return (
    <>
      <button type="button" onClick={picture.pick}>
        사진
      </button>
      {picture.layer}
    </>
  );
};
const click = async (name: string | RegExp) => act(async () => void fireEvent.click(await screen.findByRole("button", { name })));
const deviceOpened = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  mockEnabled = true;
  jest.spyOn(HTMLInputElement.prototype, "click").mockImplementation(deviceOpened);
  window.history.pushState({}, "", "/a/s/boards/0123456789abcdef01234567#docs");
});
afterEach(() => {
  cleanup();
  jest.restoreAllMocks();
  window.history.pushState({}, "", "/");
});

it("드라이브를 고르면 지금 보드의 드라이브에서 그림만 고르게 하고, 고른 그림을 넘긴다", async () => {
  render(<Tool />);
  await click("사진");
  await click(/드라이브에서/);
  await screen.findByText("자료 고르는 창");
  expect(mockWish.boardId).toBe("0123456789abcdef01234567");
  expect(["산.jpg", "예산.xlsx"].map(mockWish.accepts)).toEqual([true, false]);
  const picture = new File(["a"], "산.jpg", { type: "image/jpeg" });
  act(() => mockWish.onFiles([picture]));
  expect(onPicture).toHaveBeenCalledWith(picture);
  expect(deviceOpened).not.toHaveBeenCalled();
});

it("이 기기를 고르면 파일 창을 열고, 물어보는 창은 닫는다", async () => {
  render(<Tool />);
  await click("사진");
  await click(/이 기기에서/);
  expect(deviceOpened).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("드라이브를 켜지 않은 학원은 묻지 않고 바로 파일 창을 연다", async () => {
  mockEnabled = false;
  render(<Tool />);
  await click("사진");
  expect(deviceOpened).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("accept에 적힌 확장자만 고를 수 있다", () => {
  const can = namesOf(".xlsx,.md,text/plain");
  expect(["예산.XLSX", "글.md", "산.jpg"].map(can)).toEqual([true, true, false]);
});
