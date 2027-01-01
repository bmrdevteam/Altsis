import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import i18n from "i18n";
import LanguageGroup from "./LanguageGroup";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const mockDb = { R: jest.fn(), C: jest.fn(), U: jest.fn(), D: jest.fn() };
const mockSetCurrentUser = jest.fn();
const onSaved = jest.fn();
let mockEnabled = true;
let mockNoSchool = false;
let mockUser: Record<string, unknown> = { _id: "u1" };

jest.mock("hooks/useDatabase", () => () => mockDb);
jest.mock("hooks/useAPIv2", () => ({ ALERT_ERROR: jest.fn() }));
jest.mock("contexts/authContext", () => ({
  useAuth: () => ({
    currentUser: mockUser,
    setCurrentUser: mockSetCurrentUser,
    ...(mockNoSchool
      ? { schoollessAcademy: { i18nEnabled: mockEnabled, defaultLocale: "ko" } }
      : { currentSchool: { academyFeatures: { i18nEnabled: mockEnabled, defaultLocale: "ko" } } }),
  }),
}));

let root: Root;
let container: HTMLDivElement;

const button = (name: string) =>
  Array.from(
    container.querySelectorAll<HTMLElement>("button, [role=button]")
  ).find((el) => el.textContent === name) as HTMLElement;
const pressed = (name: string) => button(name).getAttribute("aria-pressed");
const draw = () => act(async () => root.render(<LanguageGroup onSaved={onSaved} />));

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockUser = { _id: "u1" };
  mockEnabled = true;
  mockNoSchool = false;
  await i18n.changeLanguage("ko");
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await draw();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("설정 › 사용자 정보 › 언어", () => {
  test("지금 언어가 눌려 있고, 다시 눌러도 저장하지 않는다", () => {
    expect(pressed("한국어")).toBe("true");
    expect(pressed("English")).toBe("false");
    act(() => button("한국어").click());
    expect(mockDb.U).not.toHaveBeenCalled();
  });

  test("English를 누르면 바로 내 계정의 언어가 바뀐다", async () => {
    mockDb.U.mockResolvedValue({ locale: "en" });
    act(() => button("English").click());
    expect(pressed("English")).toBe("true");
    act(() => button("English").click()); // 저장하는 동안 거듭 눌러도 한 번만 보낸다
    await flush();

    expect(mockDb.U).toHaveBeenCalledTimes(1);
    expect(mockDb.U).toHaveBeenCalledWith({
      location: "users/locale",
      data: { locale: "en" },
    });
    expect(mockSetCurrentUser).toHaveBeenCalledWith({ _id: "u1", locale: "en" });
    // 화면을 새로 그리기 전에 누르던 자리를 주소에 남긴다.
    expect(onSaved.mock.invocationCallOrder[0]).toBeLessThan(
      mockSetCurrentUser.mock.invocationCallOrder[0]
    );
  });

  test("저장에 실패하면 계정을 바꾸지 않고 원래 언어로 돌아온다", async () => {
    mockDb.U.mockRejectedValue(new Error("fail"));
    act(() => button("English").click());
    await flush();
    expect(mockSetCurrentUser).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
    expect(pressed("한국어")).toBe("true");
  });

  test("언어 전환을 끈 학원에는 보이지 않는다", async () => {
    mockEnabled = false;
    await draw();
    expect(container.textContent).toBe("");
  });

  test("소속 학교가 없는 계정도 학원의 설정에 따라 고른다", async () => {
    mockNoSchool = true;
    await draw();
    expect(pressed("한국어")).toBe("true");
    mockEnabled = false;
    await draw();
    expect(container.textContent).toBe("");
  });
});
