import { act, render, screen, waitFor } from "@testing-library/react";
import i18n from "./index";
import I18nSync from "./I18nSync";
import { getGuestAcademy, setGuestAcademy } from "./guestAcademy";
import { useGuestLocale } from "./useGuestLocale";

let mockAuth: any = null;
const mockRAcademy = jest.fn();
let mockCookies: { academyId?: string } = {};

jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => mockAuth }));
jest.mock("hooks/useAPIv2", () => ({
  __esModule: true,
  default: () => ({ AcademyAPI: { RAcademy: mockRAcademy } }),
}));
jest.mock("react-cookie", () => ({ useCookies: () => [mockCookies] }));

const english = { academyId: "abc", academyName: "ABC", i18nEnabled: true, defaultLocale: "en" as const };
const signedIn = (locale?: string) => ({
  currentUser: { _id: "u1", locale },
  currentSchool: { academyFeatures: { i18nEnabled: true, defaultLocale: "en" } },
});

const Page = ({ academyId }: { academyId?: string | null }) => {
  useGuestLocale(academyId);
  return <div>{i18n.t("common:login.findPassword")}</div>;
};

beforeEach(() => {
  mockAuth = null;
  mockCookies = {};
  mockRAcademy.mockReset();
});

afterEach(async () => {
  act(() => setGuestAcademy(null));
  await act(async () => {
    await i18n.changeLanguage("ko");
  });
});

describe("로그인 전 화면의 언어", () => {
  test("학원을 고르기 전에는 한국어, 고르면 그 학원의 기본 언어", async () => {
    render(<I18nSync />);
    expect(i18n.language).toBe("ko");
    act(() => setGuestAcademy(english));
    await waitFor(() => expect(i18n.language).toBe("en"));
    expect(document.documentElement.lang).toBe("en");
    act(() => setGuestAcademy(null));
    await waitFor(() => expect(i18n.language).toBe("ko"));
  });

  test("스위치가 꺼진 학원은 한국어", async () => {
    render(<I18nSync />);
    act(() => setGuestAcademy({ ...english, i18nEnabled: false }));
    await act(async () => {});
    expect(i18n.language).toBe("ko");
  });

  test("로그인하면 사용자 언어, 로그아웃하면 다시 학원 기본 언어", async () => {
    const view = render(<I18nSync />);
    act(() => setGuestAcademy(english));
    await waitFor(() => expect(i18n.language).toBe("en"));

    mockAuth = signedIn("ko");
    view.rerender(<I18nSync />);
    await waitFor(() => expect(i18n.language).toBe("ko"));

    mockAuth = { currentUser: undefined, currentSchool: undefined };
    view.rerender(<I18nSync />);
    await waitFor(() => expect(i18n.language).toBe("en"));
  });

  test("주소의 학원을 읽어 화면을 그 언어로 다시 그린다", async () => {
    mockRAcademy.mockResolvedValue({ academy: english });
    render(
      <>
        <I18nSync />
        <Page academyId="abc" />
      </>
    );
    expect(screen.getByText(i18n.getFixedT("ko")("common:login.findPassword"))).toBeInTheDocument();
    expect(await screen.findByText(i18n.getFixedT("en")("common:login.findPassword"))).toBeInTheDocument();
    expect(mockRAcademy).toHaveBeenCalledWith({ query: { academyId: "abc" } });
    expect(getGuestAcademy()).toEqual({ academyId: "abc", i18nEnabled: true, defaultLocale: "en" });
  });

  test("주소에 학원이 없으면 지난번에 고른 학원(쿠키)을 따른다", async () => {
    mockCookies = { academyId: "abc" };
    mockRAcademy.mockResolvedValue({ academy: english });
    render(
      <>
        <I18nSync />
        <Page />
      </>
    );
    await waitFor(() => expect(i18n.language).toBe("en"));
  });

  test("학원 고르기 화면(null)은 쿠키가 있어도 한국어로 돌아간다", async () => {
    mockCookies = { academyId: "abc" };
    act(() => setGuestAcademy(english));
    render(
      <>
        <I18nSync />
        <Page academyId={null} />
      </>
    );
    await waitFor(() => expect(i18n.language).toBe("ko"));
    expect(mockRAcademy).not.toHaveBeenCalled();
    expect(getGuestAcademy()).toBeNull();
  });

  test("없는 학원이면 한국어, 로그인한 사람은 학원을 다시 읽지 않는다", async () => {
    mockRAcademy.mockRejectedValue(new Error("404"));
    const view = render(
      <>
        <I18nSync />
        <Page academyId="nothere" />
      </>
    );
    await waitFor(() => expect(mockRAcademy).toHaveBeenCalledTimes(1));
    expect(i18n.language).toBe("ko");
    view.unmount();

    mockRAcademy.mockClear();
    mockAuth = signedIn();
    render(<Page academyId="abc" />);
    await act(async () => {});
    expect(mockRAcademy).not.toHaveBeenCalled();
  });
});
