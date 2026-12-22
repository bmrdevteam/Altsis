import { useEffect } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { ThemeMode, useTheme } from "contexts/themeContext";
import { useAuth } from "contexts/authContext";
import { isDesignStyle } from "utils/designStyle";
import { normalizeCustomThemes } from "utils/themeLibrary";

type SavedTheme = Awaited<ReturnType<ReturnType<typeof useAPIv2>["ThemeSettingsAPI"]["RThemeSettings"]>>;
type ThemeSetters = Pick<ReturnType<typeof useTheme>, "setTheme" | "setDesignStyle" | "setCustomThemes">;

/** 서버에 저장한 테마 설정을 화면에 적용한다. 로그인 뒤(useServerTheme)와 「테마」 화면이 같이 쓴다. */
export const applySavedTheme = (saved: SavedTheme, t: ThemeSetters) => {
  if (saved.selectedTheme) t.setTheme(saved.selectedTheme as ThemeMode);
  if (isDesignStyle(saved.designStyle)) t.setDesignStyle(saved.designStyle);
  // 예전 서버는 customThemes 없이 colors만 준다 → 「내 테마」 하나로
  t.setCustomThemes(normalizeCustomThemes(saved.customThemes, saved.colors), saved.activeCustomThemeId);
};

/**
 * 로그인한 사람의 서버 테마를 한 번 읽어 모든 화면에 적용한다(#2496).
 * 예전에는 「테마」 화면만 서버 값을 읽어, 다른 기기에서 고른 테마가 그 화면을 열기 전까지 적용되지 않았고
 * 화면을 열기만 해도 색이 바뀌었다. 서버에 닿지 못하면 이 기기에 저장된 값을 그대로 쓴다.
 */
const useServerTheme = (userKey?: string) => {
  const { ThemeSettingsAPI } = useAPIv2();
  const { setTheme, setDesignStyle, setCustomThemes } = useTheme();
  useEffect(() => {
    if (!userKey) return;
    let alive = true;
    ThemeSettingsAPI.RThemeSettings()
      .then((saved) => alive && applySavedTheme(saved, { setTheme, setDesignStyle, setCustomThemes }))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [userKey]); // eslint-disable-line react-hooks/exhaustive-deps
};

/**
 * 테마 문맥을 읽는 일은 이 작은 컴포넌트에만 둔다. RouterPage가 직접 읽으면 테마가 바뀔 때마다
 * 라우터 전체가 다시 그려졌다(#2496).
 */
export const ServerThemeSync = () => {
  const { currentUser } = useAuth();
  useServerTheme(currentUser ? `${currentUser.academyId}/${currentUser._id}` : undefined);
  return null;
};

export default useServerTheme;
