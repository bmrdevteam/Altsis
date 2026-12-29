/** 저장된 문서를 다른 모드의 새 문서로: 원본의 내용을 옮기고, 지금 모드는 고를 수 없다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import ConvertPopup from "./ConvertPopup";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
const mockSource = jest.fn();
jest.mock("hooks/useSourceFileAPI", () => ({ __esModule: true, default: () => ({ RPostSource: mockSource }) }));

const onStart = jest.fn();
const open = (docSource?: { mode: string; key: string }) =>
  render(<ConvertPopup post={{ _id: "p1", title: "계획", docSource } as any} content="할 일" onStart={onStart} onClose={jest.fn()} />);
const pick = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
beforeEach(() => onStart.mockReset());

test("글 문서는 본문으로 새 발표를 연다", async () => {
  open();
  expect(screen.queryByRole("button", { name: "문서" })).toBeNull();
  await pick("발표");
  expect(onStart).toHaveBeenCalledWith({ importedMode: "slides", importedMarkdown: "할 일", importedTitle: "계획" });
  expect(mockSource).not.toHaveBeenCalled();
});

test("홈페이지는 원본 파일을 읽어 그림까지 새 문서로 옮긴다", async () => {
  const html = '<html><body><h2>바다</h2><img src="data:image/png;base64,AAAA"></body></html>';
  mockSource.mockResolvedValue(new TextEncoder().encode(html).buffer);
  open({ mode: "site", key: "k" });
  expect(screen.queryByRole("button", { name: "홈페이지" })).toBeNull();
  await pick("문서");
  expect(onStart).toHaveBeenCalledWith({
    importedMode: "document",
    importedMarkdown: "## 바다\n\n![](data:image/png;base64,AAAA)",
    importedTitle: "계획",
  });
});
