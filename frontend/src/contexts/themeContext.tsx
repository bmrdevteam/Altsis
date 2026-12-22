import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useMemo,
} from "react";
import {
  CustomThemeColors,
  applyCustomTheme,
  clearCustomTheme,
} from "../utils/themeGenerator";
import { CustomTheme, normalizeCustomThemes } from "../utils/themeLibrary";
import {
  DESIGN_STYLE_STORAGE_KEY,
  DesignStyle,
  resolveDesignStyle,
} from "../utils/designStyle";

export type ThemeMode =
  | "light"
  | "dark"
  | "high-contrast"
  | "sepia"
  | "warm"
  | "system"
  | "custom";

type PresetTheme = Exclude<ThemeMode, "system" | "custom">;

interface ThemeContextValue {
  theme: ThemeMode;
  resolvedTheme: PresetTheme | "custom";
  darkModeActive: boolean;
  /** 지금 쓰는 사용자 정의 테마의 색 */
  customColors: CustomThemeColors;
  /** 사용자 정의 테마 목록 (항상 1개 이상) */
  customThemes: CustomTheme[];
  activeCustomThemeId: string;
  setTheme: (mode: ThemeMode) => void;
  /** 목록을 바꾼다. activeId를 주면 쓸 테마도 함께 바꾼다 */
  setCustomThemes: (themes: CustomTheme[], activeId?: string) => void;
  /** 색 테마와 따로 고르는 화면 모양 (data-style) */
  designStyle: DesignStyle;
  setDesignStyle: (style: DesignStyle) => void;
}

const STORAGE_THEMES = "customThemes";
const STORAGE_ACTIVE_THEME = "activeCustomThemeId";
/** 예전(테마 하나) 저장 키 — 처음 한 번 목록으로 옮겨 온다 */
const STORAGE_LEGACY_COLORS = "customThemeColors";

function readJSON(key: string): unknown {
  const raw = window.localStorage.getItem(key);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[theme] ${key} 값을 읽지 못해 무시합니다`, err);
    return undefined;
  }
}

function loadStoredThemes(): { themes: CustomTheme[]; activeId: string } {
  const themes = normalizeCustomThemes(
    readJSON(STORAGE_THEMES),
    readJSON(STORAGE_LEGACY_COLORS)
  );
  const storedActive = window.localStorage.getItem(STORAGE_ACTIVE_THEME);
  const activeId = themes.some((t) => t.id === storedActive)
    ? (storedActive as string)
    : themes[0].id;
  return { themes, activeId };
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function applyPresetTheme(theme: PresetTheme) {
  clearCustomTheme();
  document.documentElement.dataset.theme = theme;
}

export const ThemeProvider = ({ children }: { children: React.ReactNode }) => {
  const [theme, setThemeState] = useState<ThemeMode>("high-contrast");
  const [customThemes, setCustomThemesState] = useState<CustomTheme[]>(() =>
    normalizeCustomThemes(undefined)
  );
  const [activeCustomThemeId, setActiveCustomThemeId] = useState<string>(
    () => customThemes[0].id
  );
  const [designStyle, setDesignStyleState] = useState<DesignStyle>("classic");
  const [loading, setLoading] = useState(true);

  const resolvedTheme: PresetTheme | "custom" =
    theme === "system" ? getSystemTheme() : theme;

  const setTheme = useCallback((mode: ThemeMode) => {
    window.localStorage.setItem("appTheme", mode);
    setThemeState(mode);
  }, []);

  const setDesignStyle = useCallback((style: DesignStyle) => {
    window.localStorage.setItem(DESIGN_STYLE_STORAGE_KEY, style);
    setDesignStyleState(style);
  }, []);

  const setCustomThemes = useCallback(
    (themes: CustomTheme[], activeId?: string) => {
      const next = normalizeCustomThemes(themes);
      const wanted = activeId ?? activeCustomThemeId;
      const resolved = next.some((t) => t.id === wanted) ? wanted : next[0].id;
      const active = next.find((t) => t.id === resolved) ?? next[0];

      // 같은 값이면 문맥을 바꾸지 않는다: 바뀔 때마다 읽는 화면이 다시 그려진다(#2496)
      setCustomThemesState((prev) =>
        JSON.stringify(prev) === JSON.stringify(next) ? prev : next
      );
      setActiveCustomThemeId(resolved);
      window.localStorage.setItem(STORAGE_THEMES, JSON.stringify(next));
      window.localStorage.setItem(STORAGE_ACTIVE_THEME, resolved);
      // 예전 화면이 읽는 키는 지금 테마 색으로 맞춰 둔다
      window.localStorage.setItem(
        STORAGE_LEGACY_COLORS,
        JSON.stringify(active.colors)
      );
    },
    [activeCustomThemeId]
  );

  const customColors = (
    customThemes.find((t) => t.id === activeCustomThemeId) ?? customThemes[0]
  ).colors;

  // Initialize theme from localStorage
  useEffect(() => {
    const stored = window.localStorage.getItem("appTheme") as ThemeMode | null;
    if (stored) {
      setThemeState(stored);
    }
    setDesignStyleState(
      resolveDesignStyle(
        window.localStorage.getItem(DESIGN_STYLE_STORAGE_KEY),
        stored
      )
    );

    const storedThemes = loadStoredThemes();
    setCustomThemesState(storedThemes.themes);
    setActiveCustomThemeId(storedThemes.activeId);

    setLoading(false);
  }, []);

  // Apply theme to DOM whenever it changes
  useEffect(() => {
    if (resolvedTheme === "custom") {
      applyCustomTheme(customColors);
    } else {
      applyPresetTheme(resolvedTheme);
    }
  }, [resolvedTheme, customColors]);

  useEffect(() => {
    document.documentElement.dataset.style = designStyle;
  }, [designStyle]);

  // Listen for system theme changes when in "system" mode
  useEffect(() => {
    if (theme !== "system") return;

    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = () => {
      applyPresetTheme(getSystemTheme());
    };
    mql.addEventListener("change", handler);
    return () => mql.removeEventListener("change", handler);
  }, [theme]);

  const darkModeActive = resolvedTheme === "dark";

  const value: ThemeContextValue = useMemo(
    () => ({
      theme,
      resolvedTheme,
      darkModeActive,
      customColors,
      customThemes,
      activeCustomThemeId,
      setTheme,
      setCustomThemes,
      designStyle,
      setDesignStyle,
    }),
    [theme, resolvedTheme, darkModeActive, customColors, customThemes, activeCustomThemeId, setTheme, setCustomThemes, designStyle, setDesignStyle]
  );

  return (
    <ThemeContext.Provider value={value}>
      {!loading && children}
    </ThemeContext.Provider>
  );
};
