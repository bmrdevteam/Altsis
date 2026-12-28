/** 공유 링크로 여는 홈페이지: 앱과 떼어 놓은 틀에서 그리고, 끊긴 링크는 까닭을 알린다. */
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SharedSite from "./SharedSite";

const mockRead = jest.fn();
const mockApi = { RSharedSite: (token: string) => mockRead(token) };
jest.mock("hooks/useSourceFileAPI", () => ({ __esModule: true, default: () => mockApi }));

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver ?? (class { observe() {} disconnect() {} unobserve() {} } as never);
});

const open = () =>
  render(
    <MemoryRouter initialEntries={["/share/school.abc"]}>
      <Routes>
        <Route path="share/:token" element={<SharedSite />} />
      </Routes>
    </MemoryRouter>,
  );

const bytes = (body: string) => new TextEncoder().encode(`<html><head><title>우리 반</title></head><body>${body}</body></html>`).buffer;

test("주소의 홈페이지를 보이고, 검색에서 뺀다", async () => {
  mockRead.mockResolvedValue(bytes("<p>바다</p>"));
  open();
  const frame = await screen.findByTitle("우리 반");
  expect(mockRead).toHaveBeenCalledWith("school.abc");
  expect(frame.getAttribute("srcdoc")).toContain("바다");
  expect(document.title).toBe("우리 반");
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("스크립트가 있으면 앱에 닿지 못하는 틀에서 돈다", async () => {
  mockRead.mockResolvedValue(bytes("<script>draw()</script>"));
  open();
  const sandbox = (await screen.findByTitle("우리 반")).getAttribute("sandbox");
  expect(sandbox).toContain("allow-scripts");
  expect(sandbox).not.toContain("allow-same-origin");
});

test("끊긴 링크는 열 수 없다고 알린다", async () => {
  mockRead.mockRejectedValue(new Error("404"));
  open();
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("열 수 없는 링크입니다."));
});
