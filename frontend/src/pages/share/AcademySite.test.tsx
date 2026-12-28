/** 짧은 주소로 여는 홈페이지. 없으면 예전 공개 웹사이트로 넘긴다. */
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import AcademySite from "./AcademySite";

const mockRead = jest.fn();
const mockApi = { RAcademySite: (...args: string[]) => mockRead(...args) };
jest.mock("hooks/useSourceFileAPI", () => ({ __esModule: true, default: () => mockApi, academySiteUrl: (id: string, name: string) => `https://server.example/${id}/${name}` }));
jest.mock("routes/redirects", () => ({ SitesPublicRedirect: () => <p>예전 웹사이트</p> }));

beforeAll(() => {
  window.ResizeObserver = window.ResizeObserver ?? (class { observe() {} disconnect() {} unobserve() {} } as never);
});
beforeEach(() => mockRead.mockReset());

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="sites/:academyId/*" element={<AcademySite />} />
      </Routes>
    </MemoryRouter>,
  );
const html = "<html><head><title>달빛축제</title></head><body><p>무대</p></body></html>";
const robots = () => document.querySelector('meta[name="robots"]');

test("이름의 홈페이지를 보이고, 검색 노출을 켜지 않았으면 검색에서 뺀다", async () => {
  mockRead.mockResolvedValue({ html, searchable: false });
  open("/sites/dalbit/festival");
  expect((await screen.findByTitle("달빛축제")).getAttribute("srcdoc")).toContain("무대");
  expect(mockRead).toHaveBeenCalledWith("dalbit", "festival");
  expect(robots()).toHaveAttribute("content", "noindex, nofollow");
});

test("검색 노출을 켠 대표 홈페이지", async () => {
  mockRead.mockResolvedValue({ html, searchable: true });
  open("/sites/dalbit");
  await screen.findByTitle("달빛축제");
  expect(mockRead).toHaveBeenCalledWith("dalbit", "");
  expect(robots()).toBeNull();
  expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute("href", "https://server.example/dalbit/");
});

test("없는 주소와 예전 사이트의 파일은 예전 웹사이트로 넘긴다", async () => {
  mockRead.mockRejectedValue(new Error("404"));
  open("/sites/dalbit/about.html");
  expect(await screen.findByText("예전 웹사이트")).toBeInTheDocument();
  mockRead.mockClear();
  open("/sites/dalbit/css/style.css");
  expect((await screen.findAllByText("예전 웹사이트")).length).toBe(2);
  expect(mockRead).not.toHaveBeenCalled();
});
