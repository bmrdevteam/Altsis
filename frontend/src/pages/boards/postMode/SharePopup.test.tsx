/** 홈페이지 공유: 켜고, 짧은 주소를 정하고, 복사하고, 끈다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import type { TLinkChange, TPublicLink } from "hooks/usePostLinkAPI";
import SharePopup from "./SharePopup";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
const OFF: TPublicLink = { token: null, academyId: "school", name: "", main: false, searchable: false, may: { searchable: false, main: false }, mainTitle: null };
let mockLink = OFF;
const mockChange = jest.fn();
const mockSet = async (next: Partial<TPublicLink>) => (mockLink = { ...mockLink, ...next });
const mockApi = {
  RPostLink: async () => mockLink,
  CPostLink: () => mockSet({ token: "school.abc" }),
  UPostLink: (_: string, change: TLinkChange) => {
    mockChange(change);
    return mockSet(change);
  },
  DPostLink: () => mockSet({ ...OFF, may: mockLink.may }),
};
jest.mock("hooks/usePostLinkAPI", () => ({ ...jest.requireActual("hooks/usePostLinkAPI"), __esModule: true, default: () => mockApi }));

const writeText = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  mockLink = OFF;
  mockChange.mockClear();
  writeText.mockClear();
  Object.assign(navigator, { clipboard: { writeText } });
});
const { origin } = window.location;
const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
const flip = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("checkbox", { name }));
  });

test("링크를 만들어 복사하고 끈다", async () => {
  render(<SharePopup postId="p1" onClose={jest.fn()} />);
  await screen.findByRole("button", { name: "링크 만들기" });
  expect(screen.queryByRole("textbox")).toBeNull();
  await press("링크 만들기");
  await press("복사");
  expect(writeText).toHaveBeenCalledWith(`${origin}/share/school.abc`);
  expect(screen.getByRole("button", { name: "복사됨" })).toBeInTheDocument();
  await press("끄기");
  expect(screen.getByRole("button", { name: "링크 만들기" })).toBeInTheDocument();
});

test("이름을 저장하면 짧은 주소를 복사한다", async () => {
  mockLink = { ...OFF, token: "school.abc" };
  render(<SharePopup postId="p1" onClose={jest.fn()} />);
  const box = await screen.findByRole("textbox", { name: "주소 이름" });
  expect(screen.queryByRole("button", { name: "저장" })).toBeNull();
  fireEvent.change(box, { target: { value: "Festival" } });
  await press("저장");
  expect(mockChange).toHaveBeenCalledWith({ name: "festival" });
  await press("복사");
  expect(writeText).toHaveBeenCalledWith(`${origin}/sites/school/festival`);
});

test("검색 노출과 대표는 정할 수 있는 사람에게만 보인다", async () => {
  mockLink = { ...OFF, token: "school.abc" };
  render(<SharePopup postId="p1" onClose={jest.fn()} />);
  await screen.findByRole("textbox");
  expect(screen.queryByRole("checkbox")).toBeNull();
});

test("먼저 있던 대표를 바꿀 때는 확인한다", async () => {
  mockLink = { ...OFF, token: "school.abc", may: { searchable: true, main: true }, mainTitle: "학교 소개" };
  const confirm = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<SharePopup postId="p1" onClose={jest.fn()} />);
  await screen.findByRole("textbox");
  await flip("대표 홈페이지");
  expect(confirm.mock.calls[0][0]).toContain("학교 소개");
  expect(mockChange).not.toHaveBeenCalled();
  await flip("대표 홈페이지");
  expect(mockChange).toHaveBeenCalledWith({ main: true });
  expect(screen.queryByRole("textbox")).toBeNull();
  await press("복사");
  expect(writeText).toHaveBeenCalledWith(`${origin}/sites/school`);
  await flip("검색 노출");
  expect(mockChange).toHaveBeenLastCalledWith({ searchable: true });
});
