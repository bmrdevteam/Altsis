import { act, render } from "@testing-library/react";
import { ThemeProvider, useTheme } from "./themeContext";

// #2496: 같은 테마 값을 다시 넣으면 문맥이 바뀌지 않아야 한다.
// 바뀌면 문맥을 읽는 화면이 다시 그려지고, 그 화면이 서버 값을 또 넣어 끝없이 되풀이됐다.
test("같은 테마를 다시 넣어도 읽는 화면을 다시 그리지 않는다", () => {
  let renders = 0;
  let api: ReturnType<typeof useTheme> | null = null;
  const Reader = () => {
    renders += 1;
    api = useTheme();
    return null;
  };
  render(
    <ThemeProvider>
      <Reader />
    </ThemeProvider>
  );
  const before = renders;
  const t = api!;
  act(() => {
    t.setTheme(t.theme);
    t.setDesignStyle(t.designStyle);
    t.setCustomThemes(JSON.parse(JSON.stringify(t.customThemes)), t.activeCustomThemeId);
  });
  expect(renders).toBe(before);
});
