/**
 * 종이(A4) 치수. 쪽 보기(화면)와 인쇄가 같은 값을 써야 화면에서 본 줄바꿈이 종이에서도 같다.
 * 스타일 쪽 값(markdown.module.scss의 쪽 보기)은 여기와 맞춘다.
 */
export const PAGE = {
  widthMm: 210,
  heightMm: 297,
  marginTopMm: 20,
  marginSideMm: 18,
} as const;

/** 본문이 들어가는 높이(mm). 쪽 보기의 쪽 경계선 간격이다. */
export const PAGE_CONTENT_HEIGHT_MM = PAGE.heightMm - PAGE.marginTopMm * 2;

/**
 * 인쇄하는 동안만 쓰는 종이 규칙. 여백을 쪽 보기와 맞추고 아래 가운데에 쪽 번호를 찍는다.
 * 한 쪽짜리 문서(가정통신문 등)에 「1 / 1」이 찍히지 않게 첫 쪽에는 번호를 두지 않는다.
 * 쪽 번호(여백 상자)를 모르는 브라우저는 번호 없이 인쇄한다.
 */
export const printPageCss = (): string =>
  [
    `@page { size: A4; margin: ${PAGE.marginTopMm}mm ${PAGE.marginSideMm}mm;`,
    `  @bottom-center { content: counter(page) " / " counter(pages); font-size: 9pt; } }`,
    `@page :first { @bottom-center { content: none; } }`,
  ].join("\n");
