/**
 * 언어가 바뀌면 화면 전체가 새 언어로 다시 그려진다(#2724).
 * 화면은 대부분 useTranslation 없이 i18n.t를 바로 쓰므로, I18nSync가 안쪽을 새로 마운트한다.
 */
import { memo, useEffect, useMemo } from "react";
import { act, render, screen } from "@testing-library/react";
import i18n from "./index";
import I18nSync from "./I18nSync";

let mockAuth: any = null;
let mockAlter: any = null;
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => mockAuth }));
jest.mock("contexts/alterContext", () => ({ useAlterOptional: () => mockAlter }));

const signedIn = (locale?: string) => ({
  currentUser: { _id: "u1", locale },
  currentSchool: { academyFeatures: { i18nEnabled: true, defaultLocale: "ko" } },
});
const ko = i18n.getFixedT("ko");
const en = i18n.getFixedT("en");

const mounts = jest.fn();
const unmounts = jest.fn();
/** 왼쪽 메뉴처럼 i18n.t를 바로 쓰고, 한 번 계산해 둔 글(useMemo)도 가진 화면. memo로 막혀 있다. */
const Menu = memo(() => {
  const search = useMemo(() => i18n.t("common:util.search"), []);
  useEffect(() => {
    mounts();
    return unmounts;
  }, []);
  return (
    <nav>
      <span>{i18n.t("common:action.save")}</span>
      <input placeholder={search} />
    </nav>
  );
});

beforeEach(() => {
  mockAuth = null;
  mockAlter = null;
  mounts.mockClear();
  unmounts.mockClear();
});
afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage("ko");
  });
});

const show = () => render(<I18nSync><Menu /></I18nSync>);
const again = (view: ReturnType<typeof render>) => view.rerender(<I18nSync><Menu /></I18nSync>);

describe("언어가 바뀌면 화면을 새로 그린다", () => {
  test("i18n.t를 바로 쓰는 화면과 계산해 둔 글이 새 언어로 바뀐다", () => {
    mockAuth = signedIn("ko");
    const view = show();
    expect(screen.getByText(ko("common:action.save"))).toBeInTheDocument();

    mockAuth = signedIn("en");
    again(view);
    expect(i18n.language).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(screen.getByText(en("common:action.save"))).toBeInTheDocument();
    expect(screen.getByPlaceholderText(en("common:util.search"))).toBeInTheDocument();
    expect(screen.queryByText(ko("common:action.save"))).not.toBeInTheDocument();

    mockAuth = signedIn("ko");
    again(view);
    expect(screen.getByText(ko("common:action.save"))).toBeInTheDocument();
    expect(screen.getByPlaceholderText(ko("common:util.search"))).toBeInTheDocument();
  });

  test("언어가 같으면 새로 마운트하지 않는다", () => {
    mockAuth = signedIn("ko");
    const view = show();
    mockAuth = { ...signedIn("ko"), currentUser: { _id: "u1", locale: "ko", userName: "바뀐 이름" } };
    again(view);
    again(view);
    expect(mounts).toHaveBeenCalledTimes(1);
    expect(unmounts).not.toHaveBeenCalled();
  });

  test("처음부터 영어인 사용자는 한국어로 한 번 그렸다 다시 그리지 않는다", () => {
    mockAuth = signedIn("en");
    show();
    expect(mounts).toHaveBeenCalledTimes(1);
    expect(screen.getByText(en("common:action.save"))).toBeInTheDocument();
  });

  test("Alter가 답을 쓰는 동안에는 미뤘다가 끝나면 바꾼다", () => {
    mockAuth = signedIn("ko");
    mockAlter = { isWorking: true };
    const view = show();
    mockAuth = signedIn("en");
    again(view);
    expect(i18n.language).toBe("ko");
    expect(unmounts).not.toHaveBeenCalled();
    expect(screen.getByText(ko("common:action.save"))).toBeInTheDocument();

    mockAlter = { isWorking: false };
    again(view);
    expect(i18n.language).toBe("en");
    expect(mounts).toHaveBeenCalledTimes(2);
    expect(screen.getByText(en("common:action.save"))).toBeInTheDocument();
  });
});
