import { render, screen, within } from "@testing-library/react";
import AppInstallPage from "./Index";

jest.mock("hooks/useAppNavigate", () => ({ useAppNavigate: () => jest.fn() }));
jest.mock("hooks/useAppInstall", () => ({
  useAppInstall: () => ({ platform: "desktop", browser: "chrome", installed: false, canPromptInstall: false, iosNeedsSafari: false, promptInstall: jest.fn() }),
}));

const listOf = (text: RegExp) => screen.getByText(text).closest("ol, ul") as HTMLElement;

test("차례대로 하는 일에만 번호가 붙고, 서로 다른 방법에는 붙지 않는다", () => {
  render(<AppInstallPage />);
  const ways = listOf(/주소창 오른쪽의 설치 아이콘/);
  expect(ways.tagName).toBe("UL");
  expect(within(ways).queryByText("1")).toBeNull();
  const steps = listOf(/공유 버튼을 누릅니다/);
  expect(steps.tagName).toBe("OL");
  expect(within(steps).getByText("1")).toBeTruthy();
});
