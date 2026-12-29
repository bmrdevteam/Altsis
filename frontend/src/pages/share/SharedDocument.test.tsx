/** 외부 공유로 여는 문서·파일: 학교 이름과 내용만 보이고, 끊긴 링크는 알린다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import SharedDocument from "./SharedDocument";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
jest.mock("components/drive/file/FileView", () => ({ __esModule: true, default: ({ mode, content }: any) => <p>{`${mode}:${content}`}</p> }));
const mockPrint = jest.fn();
jest.mock("utils/printArea", () => ({ printArea: (...args: unknown[]) => mockPrint(...args) }));
const mockApi = { RShared: jest.fn(), RSharedBody: jest.fn(), RSharedFile: jest.fn() };
jest.mock("hooks/useShareAPI", () => ({
  ShareAPI: {
    RShared: (...args: unknown[]) => mockApi.RShared(...args),
    RSharedBody: (...args: unknown[]) => mockApi.RSharedBody(...args),
    RSharedFile: (...args: unknown[]) => mockApi.RSharedFile(...args),
  },
}));

const base = { school: { name: "달빛고등학교", logo: null }, title: "입학 설명회", mode: "document", download: true, attachments: [] };
const open = async (shared: object | null) => {
  if (shared) mockApi.RShared.mockResolvedValue({ ...base, ...shared });
  else mockApi.RShared.mockRejectedValue(new Error("404"));
  await act(async () => {
    render(
      <MemoryRouter initialEntries={["/share/school/abc"]}>
        <Routes>
          <Route path="share/:academyId/:secret" element={<SharedDocument />} />
        </Routes>
      </MemoryRouter>,
    );
  });
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
});

test("글로 쓴 문서: 학교 이름, 제목, 내용, 첨부가 보이고 인쇄한다", async () => {
  mockApi.RSharedFile.mockResolvedValue("https://files.test/a");
  await open({ content: "강당에서 엽니다", attachments: [{ index: 0, name: "안내.pdf", size: 2048 }, { index: 2, name: "오시는 길", url: "https://example.com/" }] });
  expect(mockApi.RShared).toHaveBeenCalledWith("school", "abc");
  expect(screen.getByText("달빛고등학교")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "입학 설명회" })).toBeInTheDocument();
  expect(screen.getByText("document:강당에서 엽니다")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /오시는 길/ })).toHaveAttribute("href", "https://example.com/");
  expect(document.title).toBe("입학 설명회");
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
  fireEvent.click(screen.getByRole("button", { name: "인쇄" }));
  expect(mockPrint).toHaveBeenCalled();
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /안내.pdf/ }));
  });
  expect(mockApi.RSharedFile).toHaveBeenCalledWith("school", "abc", 0);
});

test("파일: 원본을 받아 그리고, 다운로드를 끄면 단추가 없다", async () => {
  mockApi.RSharedBody.mockResolvedValue(new TextEncoder().encode("바다").buffer);
  await open({ title: "글.txt", mode: "text", download: false });
  expect(await screen.findByText("text:바다")).toBeInTheDocument();
  expect(screen.queryByRole("button")).toBeNull();
});

test("그릴 수 없는 파일은 다운로드만 된다", async () => {
  mockApi.RSharedFile.mockResolvedValue("https://files.test/a");
  await open({ title: "묶음.zip", mode: null });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "다운로드" }));
  });
  expect(mockApi.RSharedFile).toHaveBeenCalledWith("school", "abc", undefined);
});

test("끊긴 링크는 열 수 없다고 알린다", async () => {
  await open(null);
  expect(screen.getByRole("alert")).toHaveTextContent("열 수 없는 링크입니다.");
});
