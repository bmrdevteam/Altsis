/** 외부 공유 창: 켜고, 복사하고, 기한과 다운로드를 정하고, 끈다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import ShareDialog from "./ShareDialog";
import { addDays, todayKey } from "i18n/schoolTime";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
const mockApi = { RShare: jest.fn(), UShare: jest.fn(), DShare: jest.fn() };
jest.mock("hooks/useShareAPI", () => ({
  ShareAPI: {
    RShare: (...args: unknown[]) => mockApi.RShare(...args),
    UShare: (...args: unknown[]) => mockApi.UShare(...args),
    DShare: (...args: unknown[]) => mockApi.DShare(...args),
  },
}));

const until = addDays(todayKey(), 30) as string;
const link = { path: "school/abc", until, download: true };
const target = { kind: "file", id: "f1", school: "s1" };
const url = `${window.location.origin}/share/school/abc`;

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const open = async (first: object) => {
  mockApi.RShare.mockResolvedValue(first);
  await act(async () => {
    render(<ShareDialog kind="file" id="f1" school="s1" onClose={jest.fn()} />);
  });
};

beforeEach(() => jest.clearAllMocks());

test("켜기 전에는 만들기만 보이고, 켜면 복사하고 끌 수 있다", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  mockApi.UShare.mockResolvedValue({ link, needsDownload: false });
  mockApi.DShare.mockResolvedValue({ link: null, needsDownload: false });
  await open({ link: null, needsDownload: false });
  expect(screen.queryByRole("textbox")).toBeNull();
  await press("링크 만들기");
  expect(mockApi.UShare).toHaveBeenCalledWith(target);
  expect(screen.getByRole("textbox")).toHaveValue(url);
  await press("복사");
  expect(writeText).toHaveBeenCalledWith(url);
  expect(screen.getByRole("button", { name: "복사됨" })).toBeInTheDocument();
  await press("끄기");
  expect(mockApi.DShare).toHaveBeenCalledWith(target);
  expect(screen.getByRole("button", { name: "링크 만들기" })).toBeInTheDocument();
});

test("기한과 다운로드를 바로 저장한다", async () => {
  mockApi.UShare.mockResolvedValue({ link: { ...link, until: null, download: false }, needsDownload: false });
  await open({ link, needsDownload: false });
  const limit = screen.getByRole("combobox", { name: "기한" });
  expect(limit).toHaveValue(until);
  await act(async () => {
    fireEvent.change(limit, { target: { value: "none" } });
  });
  expect(mockApi.UShare).toHaveBeenLastCalledWith(target, { until: null });
  await act(async () => {
    fireEvent.click(screen.getByRole("checkbox", { name: "다운로드" }));
  });
  expect(mockApi.UShare).toHaveBeenLastCalledWith(target, { download: true });
});

test("날짜를 직접 고른다", async () => {
  mockApi.UShare.mockResolvedValue({ link, needsDownload: false });
  await open({ link, needsDownload: false });
  fireEvent.change(screen.getByRole("combobox", { name: "기한" }), { target: { value: "pick" } });
  const day = addDays(todayKey(), 3) as string;
  const field = screen.getByLabelText("기한");
  fireEvent.change(field, { target: { value: day } });
  await act(async () => {
    fireEvent.blur(field);
  });
  expect(mockApi.UShare).toHaveBeenCalledWith(target, { until: day });
});

test("화면에서 볼 수 없는 파일은 다운로드를 끄는 칸이 없다", async () => {
  await open({ link, needsDownload: true });
  expect(screen.queryByRole("checkbox", { name: "다운로드" })).toBeNull();
});
