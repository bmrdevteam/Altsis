import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { TAiLibraryItem } from "types/schools";
import AlterLibrary from "./Index";

const mockApi = {
  RAiLibrary: jest.fn(),
  CAiLibraryItem: jest.fn(),
  UAiLibraryItem: jest.fn(),
  DAiLibraryItem: jest.fn(),
  CAiLibraryUpload: jest.fn(),
  CAiLibraryFileText: jest.fn(),
  CAiLibraryFile: jest.fn(),
  CAiLibraryReread: jest.fn(),
  RAiLibraryDownload: jest.fn(),
};
const mockUser = { _id: "u1", auth: "admin", schools: [] };
const mockSchool = { _id: "school1" };

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, default: () => ({ AIAPI: mockApi }), ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentUser: mockUser, currentSchool: mockSchool, currentSeason: { _id: "season1" }, currentRegistration: null }), useAuthMaybe: () => null }));
jest.mock("components/markdown", () => ({
  MarkdownViewer: ({ content }: { content: string }) => <div>{content}</div>,
  MarkdownEditor: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <textarea aria-label="editor" value={value} onChange={(e) => onChange(e.target.value)} />,
}));

const PDF: TAiLibraryItem = {
  _id: "pdf1", school: "school1", kind: "learning", visibility: "school", title: "체험학습 규정", content: "구분\t신청\n가족 여행\t3일 전\n".repeat(10),
  fileKey: "a/1.pdf", fileName: "규정.pdf", fileSize: 1000, skillTags: ["form-response-draft", "document-draft"], ownerName: "관리자", updatedAt: "2026-12-20T01:00:00.000Z",
};
const GUIDE: TAiLibraryItem = { _id: "g1", school: "school1", kind: "instruction", visibility: "school", title: "기안 지침", content: "짧게 쓴다", skillTags: ["document-draft"] };

let address = "";
let browserBack = () => {};
const Probe = () => {
  const location = useLocation();
  const navigate = useNavigate();
  address = location.pathname + location.search;
  browserBack = () => navigate(-1);
  return null;
};

const open = async (path = "/library") => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Probe />
      <Routes>
        <Route path="library" element={<AlterLibrary />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>
  );
  await waitFor(() => expect(screen.queryByText("불러오는 중…")).toBeNull());
};

const button = (name: string | RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
  Object.values(mockApi).forEach((fn) => fn.mockReset());
  mockApi.RAiLibrary.mockResolvedValue({ items: [PDF, GUIDE] });
  mockApi.RAiLibraryDownload.mockResolvedValue({ url: "https://files.test/view.pdf" });
  window.alert = jest.fn();
  window.confirm = jest.fn(() => true);
});

test("목록에 설명 글이 없고, 배지는 스킬 목록의 순서다", async () => {
  await open();
  const row = screen.getByText("체험학습 규정").closest("li") as HTMLElement;
  const badges = within(row).getAllByText(/^(문서|응답)$/).map((el) => el.textContent);
  expect(badges).toEqual(["문서", "응답"]);
  expect(screen.queryByText(/지침은 작성 규칙/)).toBeNull();
});

test("PDF를 열면 원문이 먼저 보이고, 「글자」 탭은 표를 표로 보인다. 주소에 항목이 남는다", async () => {
  await open();
  fireEvent.click(button("체험학습 규정"));
  expect(await screen.findByTitle("체험학습 규정")).toHaveAttribute("src", "https://files.test/view.pdf");
  expect(mockApi.RAiLibraryDownload).toHaveBeenCalledWith({ params: { itemId: "pdf1" }, query: { school: "school1", season: "season1", view: true } });
  expect(address).toBe("/library?item=pdf1");
  fireEvent.click(screen.getByRole("tab", { name: "글자" }));
  expect(screen.getAllByRole("cell")[0]).toHaveTextContent("구분");
});

test("주소로 바로 들어오면 그 항목이 열리고, 없는 항목이면 목록이다", async () => {
  await open("/library?item=g1");
  expect(screen.getByText("짧게 쓴다")).toBeInTheDocument();
  expect(button("내려받기")).toBeInTheDocument();
});

test("없는 항목 주소는 목록을 보인다", async () => {
  await open("/library?item=none");
  expect(screen.getByText("Alter 라이브러리")).toBeInTheDocument();
});

test("쓰던 글이 있을 때 브라우저 뒤로 가면 묻고, 남겠다고 하면 글과 주소가 그대로다", async () => {
  await open();
  fireEvent.click(button("기안 지침"));
  fireEvent.click(button("수정"));
  fireEvent.change(screen.getByLabelText("내용"), { target: { value: "더 길게 쓴다" } });
  (window.confirm as jest.Mock).mockReturnValue(false);
  act(() => browserBack());
  expect(window.confirm).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText("내용")).toHaveValue("더 길게 쓴다");
  expect(address).toBe("/library?item=g1&edit=1");
  (window.confirm as jest.Mock).mockReturnValue(true);
  act(() => browserBack());
  expect(address).toBe("/library?item=g1");
  expect(screen.queryByLabelText("내용")).toBeNull();
});

test("저장이 거절되면 쓴 글이 남는다", async () => {
  mockApi.UAiLibraryItem.mockRejectedValue({ response: { status: 400, data: { message: "한 스킬에는 20개까지 연결할 수 있습니다.", code: "LIBRARY_SKILL_FULL", skill: "document-draft", params: { n: 20 } } } });
  await open("/library?item=g1&edit=1");
  fireEvent.change(screen.getByLabelText("내용"), { target: { value: "고친 글" } });
  await act(async () => { fireEvent.click(button("저장")); });
  expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("「문서」"));
  expect(screen.getByLabelText("내용")).toHaveValue("고친 글");
});

test("올리기 전에 공개 범위를 고른다. 처음 값은 학교 전체가 아니라 내 자료다", async () => {
  const added = { ...PDF, _id: "pdf2", title: "새 규정" };
  mockApi.CAiLibraryUpload.mockResolvedValue({ item: added });
  await open();
  fireEvent.click(button("올리기"));
  fireEvent.change(screen.getByTestId("library-upload-input"), { target: { files: [new File(["x"], "새 규정.pdf", { type: "application/pdf" })] } });
  expect(mockApi.CAiLibraryUpload).not.toHaveBeenCalled();
  await act(async () => { fireEvent.click(button("올리기 1")); });
  const form = mockApi.CAiLibraryUpload.mock.calls[0][0].data as FormData;
  expect(form.get("visibility")).toBe("personal");
  expect(form.get("title")).toBe("새 규정");
  expect(await screen.findByRole("button", { name: "새 규정" })).toBeInTheDocument();
});

test("지침을 파일로 올리면 파일의 글이 항목의 글이 되고, 실패한 파일은 남는다", async () => {
  mockApi.CAiLibraryFileText.mockResolvedValueOnce({ fileName: "말투.md", content: "- 짧게" }).mockRejectedValueOnce({ response: { status: 400, data: { message: "너무 큽니다." } } });
  mockApi.CAiLibraryItem.mockResolvedValue({ item: { ...GUIDE, _id: "g2", title: "말투" } });
  await open();
  fireEvent.click(button("올리기"));
  fireEvent.click(screen.getByRole("radio", { name: "지침" }));
  fireEvent.change(screen.getByTestId("library-upload-input"), { target: { files: [new File(["x"], "말투.md"), new File(["yy"], "큰 것.md")] } });
  await act(async () => { fireEvent.click(button("올리기 2")); });
  expect(mockApi.CAiLibraryItem).toHaveBeenCalledWith({ data: expect.objectContaining({ kind: "instruction", title: "말투", content: "- 짧게", school: "school1" }) });
  expect(window.alert).toHaveBeenCalledWith("큰 것.md: 너무 큽니다.");
  expect(button("올리기 1")).toBeInTheDocument();
});

test("PDF 항목은 줄글 칸에서 고치고, 파일을 바꾸면 새로 읽은 글이 들어온다", async () => {
  mockApi.CAiLibraryFile.mockResolvedValue({ item: { ...PDF, fileKey: "a/2.pdf", content: "새 글" } });
  await open("/library?item=pdf1&edit=1");
  expect(screen.getByLabelText("내용")).toHaveValue(PDF.content);
  await act(async () => { fireEvent.change(screen.getByTestId("library-compose-input"), { target: { files: [new File(["x"], "새.pdf")] } }); });
  expect(screen.getByLabelText("내용")).toHaveValue("새 글");
  fireEvent.click(button("취소"));
  expect(window.confirm).not.toHaveBeenCalled();
});
