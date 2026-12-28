/** 한글 편집기를 담는 칸: 연 것과 고친 것을 주고받는다. 편집기 자체는 iframe 안의 것이라 손잡이를 흉내 낸다. */
import { createRef } from "react";
import { act, render, screen } from "@testing-library/react";
import { RibbonHostProvider } from "components/editorRibbon/ribbonHost";
import { isSaveKey } from "hooks/useSaveKey";
import HwpEditor, { THwpEditorHandle } from "./HwpEditor";
import { startStudio } from "./hwpStudio";

jest.mock("./hwpStudio", () => ({ ...jest.requireActual("./hwpStudio"), startStudio: jest.fn() }));
jest.mock("contexts/themeContext", () => ({ useTheme: () => ({ darkModeActive: false, resolvedTheme: "light", customColors: {} }) }));

const opened = { bytes: new Uint8Array([1]), text: "연 글" };
const now = { bytes: new Uint8Array([2]), text: "고친 글" };
let edit: () => void;
let keys: { KeyS?: () => void; KeyP?: () => void };
const studio = {
  open: jest.fn(),
  read: jest.fn(),
  text: () => now.text,
  onEdit: (listener: () => void) => {
    edit = listener;
    return () => {};
  },
  onHostKeys: (given: typeof keys) => {
    keys = given;
  },
  theme: jest.fn(),
};
const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
const show = async (props = {}, host = {}) => {
  const ref = createRef<THwpEditorHandle>();
  const view = render(
    <RibbonHostProvider value={{ file: <button>내려받기</button>, ...host }}>
      <HwpEditor ref={ref} file={opened} {...props} />
    </RibbonHostProvider>,
  );
  await settle();
  return { ref, ...view };
};

beforeEach(() => {
  studio.open.mockResolvedValue({ pageCount: 1 });
  studio.read.mockReturnValue(now);
  jest.spyOn(console, "error").mockImplementation(() => {});
  (startStudio as jest.Mock).mockResolvedValue(studio);
});
afterEach(() => jest.restoreAllMocks());

it("받은 파일을 열고, 지금 내용을 돌려준다", async () => {
  const { ref } = await show();
  expect(studio.open).toHaveBeenCalledWith(opened.bytes, expect.any(String));
  expect(ref.current?.opened()).toBe(true);
  expect(await ref.current?.read()).toBe(now);
  expect(screen.getByText("내려받기")).toBeTruthy();
});

it("고친 채 칸이 사라지면 마지막 내용을 넘기고, 고치지 않았으면 넘기지 않는다", async () => {
  const onClose = jest.fn();
  const first = await show({ onClose });
  first.unmount();
  expect(onClose).not.toHaveBeenCalled();
  const onEdit = jest.fn();
  const second = await show({ onClose, onEdit });
  act(() => edit());
  expect(onEdit).toHaveBeenCalled();
  second.unmount();
  expect(onClose).toHaveBeenCalledWith(now);
});

it("편집기 안에서 누른 저장과 인쇄는 화면의 것이다", async () => {
  const onSave = jest.fn();
  const onPrint = jest.fn();
  window.addEventListener("keydown", (event) => isSaveKey(event) && onSave());
  await show({}, { onPrint });
  keys.KeyS?.();
  keys.KeyP?.();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onPrint).toHaveBeenCalledTimes(1);
});

it("잠근 문서는 까닭을 말하고, 받은 내용을 그대로 돌려준다", async () => {
  studio.open.mockRejectedValueOnce(new Error("HWP_PROTECTED"));
  const { ref } = await show();
  expect(screen.getByRole("alert").textContent).toContain("잠근 한글 문서");
  expect(screen.queryByRole("button", { name: "다시 받기" })).toBeNull();
  expect(await ref.current?.read()).toBe(opened);
});

it("온전히 저장하지 못한 파일은 넘기지 않고 알린다", async () => {
  const { ref } = await show();
  studio.read.mockImplementationOnce(() => {
    throw new Error("HWP_VERIFY");
  });
  await expect(ref.current?.read()).rejects.toMatchObject({ response: { data: { message: "HWP_NOT_SAVED" } } });
});
