/** 외부 공유 창: 켜고, 복사하고, 기한과 다운로드를 정하고, 끈다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import ShareDialog from "./ShareDialog";
import { addDays, todayKey } from "i18n/schoolTime";

const mockFlags = jest.fn();
jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({ SchoolAPI: { USchoolFeatureFlags: (...args: unknown[]) => mockFlags(...args) } }) }));
let mockAuth: object | null = null;
jest.mock("contexts/authContext", () => ({ useAuth: () => mockAuth, useAuthMaybe: () => mockAuth }));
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

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = null;
});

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

test("학교가 꺼 두었으면 링크를 읽지 않고, 창에서 켜면 이어서 만든다", async () => {
  const patchCurrentSchool = jest.fn();
  const authOf = (shareEnabled: boolean) => ({ currentSchool: { _id: "s1", schoolName: "달빛고등학교", shareEnabled }, patchCurrentSchool });
  mockAuth = authOf(false);
  mockFlags.mockResolvedValue({ features: { shareEnabled: true } });
  mockApi.RShare.mockResolvedValue({ link: null, needsDownload: false });
  const dialog = <ShareDialog kind="file" id="f1" school="s1" onClose={jest.fn()} />;
  const { rerender } = render(dialog);
  expect(mockApi.RShare).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.click(screen.getByRole("checkbox", { name: "달빛고등학교에서 사용" }));
  });
  expect(mockFlags).toHaveBeenCalledWith({ params: { _id: "s1" }, data: { shareEnabled: true } });
  expect(patchCurrentSchool).toHaveBeenCalledWith({ shareEnabled: true });
  mockAuth = authOf(true);
  await act(async () => {
    rerender(<ShareDialog kind="file" id="f1" school="s1" onClose={() => undefined} />);
  });
  expect(screen.getByRole("button", { name: "링크 만들기" })).toBeInTheDocument();
});
