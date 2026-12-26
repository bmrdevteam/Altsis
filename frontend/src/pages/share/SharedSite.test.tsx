/** 공유 링크로 여는 홈페이지: 앱과 떼어 놓은 틀에서 그리고, 끊긴 링크는 까닭을 알린다. */
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SharedSite from "./SharedSite";

const mockRead = jest.fn();
const mockApi = { RSharedSite: (token: string) => mockRead(token) };
jest.mock("hooks/useSourceFileAPI", () => ({ __esModule: true, default: () => mockApi }));

const open = () =>
  render(
    <MemoryRouter initialEntries={["/share/school.abc"]}>
      <Routes>
        <Route path="share/:token" element={<SharedSite />} />
      </Routes>
    </MemoryRouter>,
  );

test("주소의 홈페이지를 앱에 닿지 못하는 틀에서 보인다", async () => {
  mockRead.mockResolvedValue(new TextEncoder().encode("<html><head><title>우리 반</title></head><body><p>바다</p></body></html>").buffer);
  open();
  const frame = await screen.findByTitle("우리 반");
  expect(mockRead).toHaveBeenCalledWith("school.abc");
  expect(frame.getAttribute("sandbox")).toContain("allow-scripts");
  expect(frame.getAttribute("sandbox")).not.toContain("allow-same-origin");
  expect(frame.getAttribute("srcdoc")).toContain("바다");
  expect(document.title).toBe("우리 반");
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
});

test("끊긴 링크는 열 수 없다고 알린다", async () => {
  mockRead.mockRejectedValue(new Error("404"));
  open();
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("열 수 없는 링크입니다."));
});
