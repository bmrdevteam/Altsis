import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import GeneratedImageCard from "./GeneratedImageCard";
import { imageFileName } from "./generatedImageFile";
import { setStorageAccount } from "utils/accountStorage";

let mockDrive = false;
const mockGet = jest.fn();
const mockFolder = jest.fn();
const mockSave = jest.fn();
jest.mock("axios", () => ({ __esModule: true, default: { get: (...args: unknown[]) => mockGet(...args) } }));
jest.mock("components/drive/useDriveEnabled", () => ({ __esModule: true, default: () => mockDrive }));
jest.mock("components/drive/driveView", () => ({ MY_SPACE: "me", itemPath: (id: string) => `/drive/${id}` }));
jest.mock("hooks/useDriveAPI", () => ({ DriveAPI: { CFolder: (...args: unknown[]) => mockFolder(...args), CFile: (...args: unknown[]) => mockSave(...args) } }));
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));
jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => () => undefined }));

const picture = { url: "https://files.example/a.png?sig=1", alt: "가을 운동장", fileKey: "haetsal/alter/generated/u1/a.png" };

describe("만든 그림 카드", () => {
  beforeEach(() => {
    mockGet.mockResolvedValue({ data: new Blob(["png"], { type: "image/png" }) });
    mockFolder.mockResolvedValue({ id: "folder" });
    mockSave.mockResolvedValue({ item: { id: "saved" } });
  });

  test("미리보기와 크게 보기·내려받기 버튼을 보인다", () => {
    const html = renderToStaticMarkup(<GeneratedImageCard url="https://files.example/a.png" alt="교육 과정 안내" />);
    expect(html).toContain("https://files.example/a.png");
    expect(html).toContain("크게 보기");
    expect(html).toContain("내려받기");
  });

  test("파일 이름은 그림 설명으로 짓고 쓸 수 없는 문자는 뺀다", () => {
    expect(imageFileName("교육/과정: 안내?", "https://x/a.webp?sig=1")).toBe("교육 과정 안내.webp");
    expect(imageFileName("", "https://x/a")).toBe("생성된 이미지.png");
  });

  test("발표에 넣기: 서버에서 받은 파일을 화면에 넘기고, 넣었으면 다시 넣을 수 있다", async () => {
    const insert = jest.fn(async (_file: File) => true);
    render(<GeneratedImageCard {...picture} onInsert={insert} />);
    fireEvent.click(screen.getByRole("button", { name: "발표에 넣기" }));
    await screen.findByRole("button", { name: "다시 넣기" });
    expect(mockGet.mock.calls[0][0]).toContain("/api/ai/alter/image");
    expect(mockGet.mock.calls[0][1]).toMatchObject({ params: { key: picture.fileKey }, withCredentials: true });
    expect(insert.mock.calls[0][0].name).toBe("가을 운동장.png");
  });

  test("발표가 열려 있지 않으면 못 넣었다고 알린다", async () => {
    const said = jest.spyOn(window, "alert").mockImplementation(() => undefined);
    render(<GeneratedImageCard {...picture} onInsert={async () => false} />);
    fireEvent.click(screen.getByRole("button", { name: "발표에 넣기" }));
    await waitFor(() => expect(said).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "발표에 넣기" })).toBeTruthy();
    said.mockRestore();
  });

  test("드라이브에 저장: 내 드라이브의 「Alter 그림」 폴더에 두고, 드라이브를 끈 학교에는 단추가 없다", async () => {
    const { unmount } = render(<GeneratedImageCard {...picture} />);
    expect(screen.queryByRole("button", { name: "드라이브에 저장" })).toBeNull();
    unmount();
    mockDrive = true;
    render(<GeneratedImageCard {...picture} />);
    fireEvent.click(screen.getByRole("button", { name: "드라이브에 저장" }));
    await screen.findByRole("button", { name: "저장했어요 · 열기" });
    expect(mockFolder).toHaveBeenCalledWith({ space: "me", parent: null }, "Alter 그림", true);
    expect(mockSave.mock.calls[0][0]).toEqual({ space: "me", parent: "folder" });
    mockDrive = false;
  });

  test("저장한 그림은 카드를 다시 그려도 저장한 것으로 남는다", async () => {
    mockDrive = true;
    setStorageAccount("u1");
    const { unmount } = render(<GeneratedImageCard {...picture} />);
    fireEvent.click(screen.getByRole("button", { name: "드라이브에 저장" }));
    await screen.findByRole("button", { name: "저장했어요 · 열기" });
    unmount();
    render(<GeneratedImageCard {...picture} />);
    expect(screen.queryByRole("button", { name: "드라이브에 저장" })).toBeNull();
    setStorageAccount("");
    mockDrive = false;
  });

  test("다시 그리기는 마지막 그림에만 준다", () => {
    const again = jest.fn();
    const { rerender } = render(<GeneratedImageCard {...picture} onAgain={again} />);
    fireEvent.click(screen.getByRole("button", { name: "다시 그리기" }));
    expect(again).toHaveBeenCalledTimes(1);
    rerender(<GeneratedImageCard {...picture} />);
    expect(screen.queryByRole("button", { name: "다시 그리기" })).toBeNull();
  });
});
