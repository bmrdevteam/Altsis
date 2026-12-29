/** 사용자를 읽기 전의 첫 화면이 마지막으로 쓴 언어로 보인다 */
import fs from "fs";
import path from "path";
import { render, screen } from "@testing-library/react";
import I18nSync from "./I18nSync";
import i18n from "./index";
import { LAST_LOCALE_KEY, readLastLocale } from "./lastLocale";

let mockAuth: any = null;
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => mockAuth }));
jest.mock("contexts/alterContext", () => ({ useAlterOptional: () => null }));

const signedIn = (locale: string) => ({
  currentUser: { _id: "u1", locale },
  currentSchool: { academyFeatures: { i18nEnabled: true } },
});
const Words = () => <span>{i18n.t("common:ui.loading")}</span>;
const show = () => render(<I18nSync><Words /></I18nSync>);

beforeEach(() => window.localStorage.clear());
afterAll(() => i18n.changeLanguage("ko"));

test("정해진 화면 언어를 남기고, 로그인을 풀면 한국어로 돌아간다", () => {
  mockAuth = signedIn("en");
  const view = show();
  expect(readLastLocale()).toBe("en");
  view.unmount();

  mockAuth = null;
  show();
  expect(screen.getByText("로딩중")).toBeInTheDocument();
  expect(readLastLocale()).toBe("ko");
});

test("남긴 것이 없거나 모르는 값이면 한국어다", () => {
  expect(readLastLocale()).toBe("ko");
  window.localStorage.setItem(LAST_LOCALE_KEY, "fr");
  expect(readLastLocale()).toBe("ko");
});

describe("public/index.html", () => {
  const html = fs.readFileSync(path.join(__dirname, "../../public/index.html"), "utf8");
  const boot = html.match(/<script>([\s\S]*?)<\/script>/)![1];
  const run = () => {
    document.body.innerHTML = '<div id="root"></div><div id="boot-status"><p></p></div>';
    // eslint-disable-next-line no-new-func
    new Function(boot)();
    return document.querySelector("#boot-status p")!.textContent;
  };

  test("첫 글도 같은 열쇠를 읽는다", () => {
    jest.useFakeTimers();
    expect(run()).toBe("로딩중");
    window.localStorage.setItem(LAST_LOCALE_KEY, "en");
    expect(run()).toBe("Loading");
    jest.useRealTimers();
  });
});
