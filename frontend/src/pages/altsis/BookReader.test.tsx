/** 책자를 누르면 파일만 받아지지 않고 그 자리에서 펼쳐진다 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { openPdf } from "components/pdf/pdfLib";
import BookReader, { useOpenBook } from "./BookReader";

jest.mock("components/pdf/pdfLib", () => ({ openPdf: jest.fn() }));
const fetchBook = jest.fn();

beforeEach(() => {
  window.ResizeObserver = class { observe() {} disconnect() {} unobserve() {} } as never;
  window.IntersectionObserver = class { observe() {} disconnect() {} } as never;
  fetchBook.mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
  window.fetch = fetchBook;
  const page = { getViewport: () => ({ width: 420, height: 595 }) };
  (openPdf as jest.Mock).mockResolvedValue({ promise: Promise.resolve({ numPages: 3, getPage: async () => page }), destroy: async () => undefined });
  jest.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

const Page = () => {
  const openBook = useOpenBook();
  const { search } = useLocation();
  return (
    <>
      <button type="button" onClick={() => openBook("/guide-books/teacher.pdf")}>
        받기
      </button>
      <output data-testid="search">{search}</output>
      <BookReader />
    </>
  );
};
const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Page />
    </MemoryRouter>,
  );

test("누르면 쪽이 모두 펼쳐지고, 뒤로 가면 읽던 자리로 돌아온다", async () => {
  open("/guide/docs?doc=getting-started");
  fireEvent.click(screen.getByText("받기"));
  expect(screen.getByRole("heading", { name: "Altsis 소책자 교사용" })).toBeInTheDocument();
  expect(await screen.findAllByRole("img", { name: /3쪽 가운데/ })).toHaveLength(3);
  expect(fetchBook).toHaveBeenCalledWith("/guide-books/teacher.pdf");
  fireEvent.click(screen.getByRole("button", { name: "뒤로" }));
  await waitFor(() => expect(screen.queryByRole("heading")).toBeNull());
  expect(screen.getByTestId("search")).toHaveTextContent("?doc=getting-started");
});

test("받은 주소로 바로 열어도 펼쳐지고, 없는 책은 열지 않는다", () => {
  const { unmount } = open("/guide?book=parent");
  expect(screen.getByRole("heading", { name: "Altsis 소책자 학부모용" })).toBeInTheDocument();
  unmount();
  open("/guide?book=../secret");
  expect(screen.queryByRole("heading")).toBeNull();
});

test("파일을 읽지 못하면 까닭과 함께 내려받기를 남긴다", async () => {
  fetchBook.mockResolvedValue({ ok: false, status: 404 });
  open("/guide?book=teacher");
  expect(await screen.findByRole("alert")).toHaveTextContent("펼치지 못했습니다");
});
