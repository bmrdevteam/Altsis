import { fireEvent, render, screen } from "@testing-library/react";
import SourceFile from "./SourceFile";

const mockOpen = jest.fn();
// 발표 엔진은 deck/test에서 따로 시험한다
jest.mock("components/deck/deckBundle", () => ({ Deck: { open: (bytes: Uint8Array) => mockOpen(bytes) } }));

test("받지 못하면 다시 시도할 수 있고, 엑셀이 아니면 까닭을 말한다", async () => {
  const silent = jest.spyOn(console, "error").mockImplementation(() => undefined);
  const load = jest.fn().mockRejectedValueOnce(new Error("끊김")).mockResolvedValue(new ArrayBuffer(4));
  render(<SourceFile mode="sheet" source="a" load={load} />);
  fireEvent.click(await screen.findByRole("button", { name: "다시 시도" }));
  expect(await screen.findByText(/읽을 수 없는 엑셀 파일입니다/)).toBeInTheDocument();
  silent.mockRestore();
});

test("파워포인트가 아니면 그렇다고 말한다", async () => {
  const silent = jest.spyOn(console, "error").mockImplementation(() => undefined);
  mockOpen.mockRejectedValue(new Error("zip"));
  render(<SourceFile mode="slides" source="c" load={async () => new ArrayBuffer(4)} />);
  expect(await screen.findByText(/읽을 수 없는 파워포인트 파일입니다/)).toBeInTheDocument();
  silent.mockRestore();
});

test("홈페이지는 스크립트 없는 문서로 그린다", async () => {
  const html = '<html><body onload="x()"><script>x()</script><h1>안내</h1></body></html>';
  render(<SourceFile mode="site" source="b" load={async () => new TextEncoder().encode(html).buffer as ArrayBuffer} />);
  const page = (await screen.findByTitle("홈페이지")).getAttribute("srcdoc");
  expect(page).toContain("<h1>안내</h1>");
  expect(page).not.toMatch(/<script|onload/);
});
