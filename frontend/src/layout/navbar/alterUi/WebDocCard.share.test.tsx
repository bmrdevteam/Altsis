import { act, fireEvent, render, screen } from "@testing-library/react";
import { MENU_SETTLE_MS } from "./AnswerMenu";
import WebDocCard from "./WebDocCard";
import { webDocFromFence } from "./webDoc";
import { sharedAppClient } from "./sharedAppClient";
import { copyPlainText } from "./answerExport";

jest.mock("contexts/authContext", () => ({
  useAuthMaybe: () => ({ currentUser: { academyId: "bmr" }, currentSchool: { _id: "s1", schoolId: "bmrhs" } }),
}));
jest.mock("./sharedAppClient", () => ({
  ...jest.requireActual("./sharedAppClient"),
  sharedAppClient: { create: jest.fn(), open: jest.fn(), revoke: jest.fn() },
}));
jest.mock("./answerExport", () => ({
  ...jest.requireActual("./answerExport"),
  copyPlainText: jest.fn(),
}));

const PAGE = "<!doctype html><html><head><title>성경 읽기</title></head><body><script>1</script></body></html>";
const doc = webDocFromFence("html", PAGE)!;

const openMenu = () => {
  fireEvent.click(screen.getByRole("button", { name: "성경 읽기 메뉴" }));
  act(() => {
    jest.advanceTimersByTime(MENU_SETTLE_MS + 10);
  });
};

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
});
afterEach(() => {
  jest.useRealTimers();
});

describe("웹 앱 학교 안 링크(2026-12-19 사용자: 공유는 학교 안 링크로)", () => {
  it("저장된 앱 초안 카드는 메뉴에서 학교 안 링크를 만들어 복사한다", async () => {
    (sharedAppClient.create as jest.Mock).mockResolvedValue({ _id: "a1" });
    (copyPlainText as jest.Mock).mockResolvedValue(true);
    render(<WebDocCard doc={doc} shareable />);
    openMenu();
    await act(async () => {
      fireEvent.click(screen.getByRole("menuitem", { name: "학교 안 링크 복사" }));
    });
    expect(sharedAppClient.create).toHaveBeenCalledWith({ school: "s1", title: "성경 읽기", html: doc.source });
    expect(copyPlainText).toHaveBeenCalledWith(`${window.location.origin}/bmr/bmrhs/alter-apps/a1`);
    expect(screen.getByRole("status").textContent).toContain("이 학교에 로그인한 사람만");
  });

  it("답 글 속 코드 블록 카드에는 링크 메뉴가 없다", () => {
    render(<WebDocCard doc={doc} />);
    openMenu();
    expect(screen.queryByRole("menuitem", { name: "학교 안 링크 복사" })).toBeNull();
  });
});
