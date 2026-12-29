import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import EvaluationFileCell from "./EvaluationFileCell";

const mockUpload = jest.fn();
const mockSign = jest.fn();
const mockAlert = jest.fn();
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({
    FileAPI: {},
  }),
  ALERT_ERROR: (err: unknown) => mockAlert(err),
}));
jest.mock("hooks/useEvaluationFileAPI", () => ({
  __esModule: true,
  default: () => ({ CEvaluationFile: mockUpload, RSignedUrlEvaluationFile: mockSign }),
}));
jest.mock("components/drive/attach/DriveAttach", () => ({ __esModule: true, default: () => null }));

const file = (name: string) => ({ originalName: name, key: `k/${name}`, mimeType: "application/pdf", size: 1 });

beforeEach(() => {
  mockUpload.mockImplementation(async ({ data }: { data: FormData }) => file((data.get("file") as File).name));
  mockSign.mockResolvedValue({ preSignedUrl: "https://example.com/a" });
});
afterEach(() => jest.clearAllMocks());

const pick = (container: HTMLElement, ...names: string[]) =>
  act(async () => {
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, {
      target: { files: names.map((name) => new File(["x"], name, { type: "application/pdf" })) },
    });
  });

const cell = (value: unknown, onSave?: (items: any[]) => Promise<unknown>) => (
  <EvaluationFileCell enrollmentId="e1" label="활동 자료" value={value} onSave={onSave} />
);

test("올리자마자 저장하고, 여러 개를 올리면 모두 남는다", async () => {
  const onSave = jest.fn().mockResolvedValue(undefined);
  const { container } = render(cell([file("a.pdf")], onSave));
  await pick(container, "b.pdf", "c.pdf");
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave.mock.calls[1][0].map((one: any) => one.originalName)).toEqual(["a.pdf", "b.pdf", "c.pdf"]);
  expect(mockUpload.mock.calls[0][0]).toMatchObject({ params: { _id: "e1" }, query: { label: "활동 자료" } });
  expect(screen.getByText("c.pdf")).toBeTruthy();
});

test("저장에 실패하면 알리고 저장된 목록으로 되돌린다", async () => {
  const onSave = jest.fn().mockRejectedValue(new Error("실패"));
  const { container } = render(cell([file("a.pdf")], onSave));
  await pick(container, "b.pdf");
  await waitFor(() => expect(mockAlert).toHaveBeenCalled());
  expect(screen.queryByText("b.pdf")).toBeNull();
  expect(screen.getByText("a.pdf")).toBeTruthy();
});

test("평가를 다시 읽어 다른 파일이 오면 그것을 보인다", () => {
  const onSave = jest.fn();
  const { rerender } = render(cell([file("a.pdf")], onSave));
  rerender(cell([file("z.pdf")], onSave));
  expect(screen.getByText("z.pdf")).toBeTruthy();
  expect(screen.queryByText("a.pdf")).toBeNull();
});

test("볼 수만 있으면 올리거나 지우는 단추가 없다", () => {
  const { container } = render(cell([file("a.pdf")]));
  expect(container.querySelector('input[type="file"]')).toBeNull();
  expect(screen.queryByLabelText(/삭제/)).toBeNull();
});
