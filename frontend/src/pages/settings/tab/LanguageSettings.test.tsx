import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import LanguageSettings from "./LanguageSettings";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
const mockSetCurrentUser = jest.fn();
let mockUser: Record<string, unknown> = { _id: "u1" };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    setCurrentUser: mockSetCurrentUser,
    currentSchool: { academyFeatures: { i18nEnabled: true, defaultLocale: "ko" } },
  }),
}));

let root: Root;
let container: HTMLDivElement;

const button = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLElement>("button, [role=button]")
  ).find((el) => el.textContent === name) as HTMLElement;
const disabled = (name: string) =>
  button(name).getAttribute("aria-disabled") === "true";

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(async () => {
  mockUser = { _id: "u1" };
  await i18n.changeLanguage("ko");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<LanguageSettings />);
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("설정 > 언어", () => {
  test("지금 언어가 눌려 있고, 바꾸기 전에는 저장할 수 없다", () => {
    expect(button("한국어").getAttribute("aria-pressed")).toBe("true");
    expect(button("English").getAttribute("aria-pressed")).toBe("false");
    expect(disabled("저장")).toBe(true);
  });

  test("English를 고르고 저장하면 내 계정의 언어가 바뀐다", async () => {
    mockDb.U.mockResolvedValue({ locale: "en" });
    act(() => button("English").click());
    expect(disabled("저장")).toBe(false);

    act(() => button("저장").click());
    await flush();

    expect(mockDb.U).toHaveBeenCalledWith({
      location: "users/locale",
      data: { locale: "en" },
    });
    expect(mockSetCurrentUser).toHaveBeenCalledWith({ _id: "u1", locale: "en" });
  });

  test("저장에 실패하면 계정을 바꾸지 않는다", async () => {
    mockDb.U.mockRejectedValue(new Error("fail"));
    act(() => button("English").click());
    act(() => button("저장").click());
    await flush();
    expect(mockSetCurrentUser).not.toHaveBeenCalled();
  });
});
