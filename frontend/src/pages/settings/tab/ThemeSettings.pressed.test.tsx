/** 색 테마 단추: 고른 것이 눌린 단추로 읽힌다 */
import "i18n";
import { render, screen } from "@testing-library/react";
import ThemeSettings from "./ThemeSettings";

const mockAPI = { ThemeSettingsAPI: { RThemeSettings: () => Promise.resolve({}), UThemeSettings: jest.fn() } };
jest.mock("../../../hooks/useAPIv2", () => ({ __esModule: true, default: () => mockAPI }));
jest.mock("../../../contexts/useServerTheme", () => ({ applySavedTheme: jest.fn() }));
jest.mock("../../../contexts/themeContext", () => ({
  useTheme: () => ({ theme: "high-contrast", setTheme: jest.fn(), customThemes: [], activeCustomThemeId: "", setCustomThemes: jest.fn(), designStyle: "modern", setDesignStyle: jest.fn() }),
}));

test("지금 쓰는 색 테마만 눌려 있다", async () => {
  render(<ThemeSettings />);
  expect(await screen.findByRole("button", { name: /고대비/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /세피아/ })).toHaveAttribute("aria-pressed", "false");
});
