import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import FilePreviewModal from "./FilePreviewModal";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ FileAPI: {} }), ALERT_ERROR: jest.fn() }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe("파일 미리보기", () => {
  let host: HTMLDivElement;
  let root: Root;
  const onClose = jest.fn();
  const signUrl = jest.fn(async () => "https://files.example/view");
  const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const press = (label: string) => act(async () => button(label)!.click());
  const escape = () => act(async () => void window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })));
  const show = (originalName: string | null, onShare?: () => void) =>
    act(async () => root.render(<FilePreviewModal file={originalName ? { originalName, key: "k" } : null} signUrl={signUrl} onShare={onShare} onClose={onClose} />));

  beforeEach(() => {
    jest.clearAllMocks();
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  test("전체 보기로 펴고 줄여도 파일을 다시 읽지 않는다", async () => {
    await show("보고서.pdf");
    const frame = host.querySelector("iframe");
    await press("전체 보기");
    expect(button("작게 보기")).not.toBeNull();
    expect(host.querySelector("iframe")).toBe(frame);
    await press("작게 보기");
    expect(host.querySelector("iframe")).toBe(frame);
    expect(signUrl).toHaveBeenCalledTimes(1);
  });

  test("ESC는 전체 보기를 먼저 줄이고, 그다음에 닫는다", async () => {
    await show("보고서.pdf");
    await press("전체 보기");
    await escape();
    expect(onClose).not.toHaveBeenCalled();
    expect(button("전체 보기")).not.toBeNull();
    await escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("다음 파일은 다시 작은 창으로 연다", async () => {
    await show("보고서.pdf");
    await press("전체 보기");
    await show(null);
    await show("사진.png");
    expect(button("전체 보기")).not.toBeNull();
  });

  test("그릴 수 없는 파일에는 전체 보기가 없고, 외부 공유는 받은 때만 있다", async () => {
    await show("자료.zip");
    expect(button("전체 보기")).toBeNull();
    expect(button("외부 공유")).toBeNull();
    expect(button("다운로드")).not.toBeNull();
    const onShare = jest.fn();
    await show("자료.zip", onShare);
    await press("외부 공유");
    expect(onShare).toHaveBeenCalled();
  });
});
