/**
 * 디자인 스타일: 색 테마와 따로 고르는 화면 모양(모서리·카드·머리 띠 등).
 * :root의 data-style 속성으로 적용한다 (style/variables.scss, 각 *.module.scss).
 */
export type DesignStyle = "classic" | "modern";

export const DESIGN_STYLE_STORAGE_KEY = "appDesignStyle";

export const isDesignStyle = (value: unknown): value is DesignStyle =>
  value === "classic" || value === "modern";

/**
 * 저장된 스타일을 고른다. 아직 고른 적이 없으면, 예전에 '따뜻한 남색' 테마로
 * 새 디자인을 미리 써 보던 사용자는 새 스타일을 그대로 쓰고 나머지는 기본.
 */
export const resolveDesignStyle = (
  storedStyle: string | null | undefined,
  theme: string | null | undefined,
): DesignStyle => {
  if (isDesignStyle(storedStyle)) return storedStyle;
  return theme === "warm" ? "modern" : "classic";
};
