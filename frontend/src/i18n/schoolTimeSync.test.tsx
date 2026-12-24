/**
 * I18nSync가 학원이 저장한 학교 시간대를 안쪽 화면이 그리기 전에 넣는다.
 * 저장하지 않은 학원은 아무것도 달라지지 않는다(화면은 브라우저 시각, 새로 마운트하지 않는다).
 */
import { useEffect } from "react";
import { render, screen } from "@testing-library/react";
import I18nSync from "./I18nSync";
import { displayTimeZone, setSchoolTimeSetting } from "./schoolTime";

let mockAuth: any = null;
jest.mock("contexts/authContext", () => ({ useAuthMaybe: () => mockAuth }));
jest.mock("contexts/alterContext", () => ({ useAlterOptional: () => null }));

const signedIn = (timezone?: string) => ({
  currentUser: { _id: "u1" },
  currentSchool: { academyFeatures: { i18nEnabled: false, ...(timezone ? { timezone } : {}) } },
});

const mounts = jest.fn();
const Clock = () => {
  useEffect(() => {
    mounts();
  }, []);
  return <span data-testid="zone">{displayTimeZone() ?? "browser"}</span>;
};
const tree = () => <I18nSync><Clock /></I18nSync>;

beforeEach(() => {
  mockAuth = null;
  mounts.mockClear();
  setSchoolTimeSetting(null);
});

test("저장하지 않은 학원은 브라우저 시각이고 다시 그려도 새로 마운트하지 않는다", () => {
  mockAuth = signedIn();
  const view = render(tree());
  expect(screen.getByTestId("zone").textContent).toBe("browser");
  mockAuth = signedIn();
  view.rerender(tree());
  expect(mounts).toHaveBeenCalledTimes(1);
});

test("저장한 학원은 첫 그림부터 학교 시간대이고, 시간대가 바뀌면 새로 그린다", () => {
  mockAuth = signedIn("America/New_York");
  const view = render(tree());
  expect(screen.getByTestId("zone").textContent).toBe("America/New_York");
  expect(mounts).toHaveBeenCalledTimes(1);

  mockAuth = signedIn("Asia/Seoul");
  view.rerender(tree());
  expect(screen.getByTestId("zone").textContent).toBe("Asia/Seoul");
  expect(mounts).toHaveBeenCalledTimes(2);

  mockAuth = signedIn();
  view.rerender(tree());
  expect(screen.getByTestId("zone").textContent).toBe("browser");
});

test("로그아웃하면 비운다", () => {
  mockAuth = signedIn("America/New_York");
  const view = render(tree());
  mockAuth = { currentUser: null, currentSchool: signedIn("America/New_York").currentSchool };
  view.rerender(tree());
  expect(screen.getByTestId("zone").textContent).toBe("browser");
});
