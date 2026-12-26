/** 홈페이지 공유 링크: 켜고, 복사하고, 끈다. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import SharePopup from "./SharePopup";

jest.mock("hooks/useAPIv2", () => ({ __esModule: true, ALERT_ERROR: jest.fn(), default: () => ({}) }));
let mockToken: string | null = null;
const mockApi = {
  RPostLink: async () => mockToken,
  CPostLink: async () => (mockToken = "school.abc"),
  DPostLink: async () => (mockToken = null),
};
jest.mock("hooks/usePostLinkAPI", () => ({ __esModule: true, default: () => mockApi }));

const press = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

test("링크를 만들어 복사하고 끈다", async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.assign(navigator, { clipboard: { writeText } });
  render(<SharePopup postId="p1" onClose={jest.fn()} />);
  await screen.findByRole("button", { name: "링크 만들기" });
  expect(screen.queryByRole("textbox")).toBeNull();
  await press("링크 만들기");
  expect(screen.getByRole("textbox")).toHaveValue(`${window.location.origin}/share/school.abc`);
  await press("복사");
  expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/school.abc`);
  expect(screen.getByRole("button", { name: "복사됨" })).toBeInTheDocument();
  await press("링크 끄기");
  expect(screen.getByRole("button", { name: "링크 만들기" })).toBeInTheDocument();
});
