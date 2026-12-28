/** 강의계획서 파일셀: 사진 나란히 보기, 크게 넘겨 보기, 올리기·지우기, 필수 검사 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import EditorParser from "editor/EditorParser";
import i18n from "i18n";
import { flagEmptyRequiredCells } from "utils/syllabusRequired";

const mockSign = jest.fn();
const mockUpload = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ FileAPI: { RSignedUrlDocument: mockSign, CUploadFileForm: mockUpload } }),
  ALERT_ERROR: jest.fn(),
}));
jest.mock("contexts/authContext", () => ({ useAuth: () => ({ currentSchool: {} }) }));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));
jest.mock("./ParsedChartBlock", () => ({ __esModule: true, default: () => null }));
jest.mock("pages/boards/altBoard/FilePreviewModal", () => ({ __esModule: true, default: () => null }));

const file = (name: string) => ({ originalName: name, key: `a/forms/${name}`, mimeType: name.endsWith("pdf") ? "application/pdf" : "image/jpeg" });
const form = (cell: object) => ({ data: [{ type: "table", data: { columns: [1], table: [[{ type: "file", id: "photo", ...cell }]] } }] });

beforeAll(() => {
  i18n.changeLanguage("ko");
});
beforeEach(() => {
  mockSign.mockReset().mockImplementation(async ({ query }) => ({ preSignedUrl: `https://files/${query.key}` }));
  mockUpload.mockReset().mockImplementation(async ({ data }) => file((data.get("file") as File).name));
});

const show = async (props: object, cell: object = { fileAccept: "image" }) => {
  const view = render(<EditorParser type="syllabus" auth="view" data={form(cell)} {...props} />);
  await act(async () => undefined);
  return view;
};

test("볼 때는 사진이 모두 보이고, 누르면 크게 떠서 앞뒤로 넘긴다", async () => {
  await show({ defaultValues: { photo: [file("1.jpg"), file("안내.pdf"), file("2.jpg")] } });
  expect(screen.getAllByRole("img").map((img) => img.getAttribute("alt"))).toEqual(["1.jpg", "2.jpg"]);
  expect(screen.getByText("안내.pdf")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "1.jpg 삭제" })).toBeNull();
  expect(screen.queryByRole("button", { name: "이미지 첨부" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "1.jpg 크게 보기" }));
  const viewer = screen.getByRole("dialog");
  expect(within(viewer).getByText("1 / 2")).toBeInTheDocument();
  expect(within(viewer).getByRole("button", { name: "이전", hidden: true })).toBeDisabled();
  fireEvent.click(within(viewer).getByRole("button", { name: "다음" }));
  expect(within(viewer).getByText("2 / 2")).toBeInTheDocument();
  await waitFor(() => expect(within(viewer).getByRole("img")).toHaveAttribute("src", "https://files/a/forms/2.jpg"));
  fireEvent.keyDown(viewer, { key: "ArrowLeft" });
  expect(within(viewer).getByText("1 / 2")).toBeInTheDocument();
  fireEvent.keyDown(viewer, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("쓸 때 올린 사진이 바로 보이고 값에 담기며, 지우면 빠진다", async () => {
  const onChange = jest.fn();
  const values: any = {};
  const { container } = await show({ auth: "edit", defaultValues: values, onChange });
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await act(async () => {
    fireEvent.change(input, { target: { files: [new File(["a"], "a.jpg", { type: "image/jpeg" }), new File(["b"], "b.jpg", { type: "image/jpeg" })] } });
  });
  expect(screen.getAllByRole("img")).toHaveLength(2);
  expect(onChange).toHaveBeenLastCalledWith(values);
  expect(values.photo.map((item: any) => item.originalName)).toEqual(["a.jpg", "b.jpg"]);

  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "a.jpg 삭제" })); });
  expect(values.photo.map((item: any) => item.originalName)).toEqual(["b.jpg"]);
});

test("최대 개수를 채우면 더하는 칸이 사라진다", async () => {
  await show({ auth: "edit", defaultValues: { photo: [file("1.jpg")] } }, { fileAccept: "image", maxFiles: 1 });
  expect(screen.queryByRole("button", { name: "이미지 첨부" })).toBeNull();
});

test("필수 파일셀은 올린 것이 없을 때만 빈 칸으로 센다", async () => {
  const { unmount } = await show({ auth: "edit", defaultValues: {} }, { required: true });
  expect(flagEmptyRequiredCells()).toBe(1);
  unmount();
  const filled = await show({ auth: "edit", defaultValues: { photo: [file("안내.pdf")] } }, { required: true });
  expect(flagEmptyRequiredCells()).toBe(0);
  filled.unmount();
  await show({ auth: "edit", defaultValues: {} }, {});
  expect(flagEmptyRequiredCells()).toBe(0);
});
