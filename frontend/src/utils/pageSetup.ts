/**
 * 문서의 용지 모양. 쪽 보기(화면)와 인쇄, Word 저장이 같은 값을 써야 화면에서 본 줄바꿈이 종이에서도 같다.
 * 정한 것은 문서 맨 앞의 노드(extensions/pageNodes.ts)에 담기고, 그린 화면에는 [data-page-setup] 요소로 남는다.
 */
export type TPageMargin = "narrow" | "normal" | "wide";
/** 쪽 번호: auto는 첫 쪽만 빼고, all은 모두, none은 없음 */
export type TPageNumber = "auto" | "all" | "none";
export type TPageSetup = { landscape: boolean; margin: TPageMargin; header: string; footer: string; number: TPageNumber };

export const PLAIN_PAGE: TPageSetup = { landscape: false, margin: "normal", header: "", footer: "", number: "auto" };
export const PAGE_MARGINS: Record<TPageMargin, { top: number; side: number }> = {
  narrow: { top: 13, side: 13 },
  normal: { top: 20, side: 18 },
  wide: { top: 25, side: 30 },
};
export const PAGE_NUMBERS: TPageNumber[] = ["auto", "all", "none"];
export const PAGE_SETUP_ATTR = "data-page-setup";
const A4 = { short: 210, long: 297 };
const LONGEST = 200;

const oneLine = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, LONGEST);

/** 모르는 값은 기본으로 */
export const pageSetupOf = (value: Partial<Record<keyof TPageSetup, unknown>> | null | undefined): TPageSetup => ({
  landscape: value?.landscape === true || value?.landscape === "true",
  margin: String(value?.margin) in PAGE_MARGINS ? (value?.margin as TPageMargin) : PLAIN_PAGE.margin,
  header: oneLine(value?.header),
  footer: oneLine(value?.footer),
  number: PAGE_NUMBERS.find((one) => one === value?.number) ?? PLAIN_PAGE.number,
});

export const isPlainPage = (setup: TPageSetup) => (Object.keys(PLAIN_PAGE) as (keyof TPageSetup)[]).every((key) => setup[key] === PLAIN_PAGE[key]);

/** 종이와 본문의 치수(mm) */
export const pageSize = ({ landscape, margin }: TPageSetup) => {
  const { top, side } = PAGE_MARGINS[margin];
  const [width, height] = landscape ? [A4.long, A4.short] : [A4.short, A4.long];
  return { width, height, top, side, body: height - top * 2 };
};

/** CSS의 content에 넣을 글 */
export const cssText = (text: string) => `"${text.replace(/[\\"]/g, "\\$&").replace(/</g, "\\3c ")}"`;

/** 그린 문서에 남은 용지 모양. 정한 것이 없으면 null */
export const pageSetupIn = (root: ParentNode | null | undefined): TPageSetup | null => {
  const data = root?.querySelector<HTMLElement>(`[${PAGE_SETUP_ATTR}]`)?.dataset;
  return data ? pageSetupOf(data) : null;
};

/**
 * 인쇄하는 동안만 쓰는 종이 규칙. 한 쪽짜리 문서(가정통신문 등)에 「1 / 1」이 찍히지 않게 기본은 첫 쪽에 번호를 두지 않는다.
 * 여백 상자를 모르는 브라우저는 머리글과 번호 없이 인쇄한다.
 */
export const printPageCss = (setup: TPageSetup = PLAIN_PAGE): string => {
  const { top, side } = pageSize(setup);
  const box = (at: string, content: string) => `  @${at} { content: ${content}; font-size: 9pt; }`;
  return [
    `@page { size: A4${setup.landscape ? " landscape" : ""}; margin: ${top}mm ${side}mm;`,
    ...(setup.header ? [box("top-center", cssText(setup.header))] : []),
    ...(setup.footer ? [box("bottom-left", cssText(setup.footer))] : []),
    ...(setup.number === "none" ? [] : [box("bottom-center", 'counter(page) " / " counter(pages)')]),
    "}",
    ...(setup.number === "auto" ? ["@page :first { @bottom-center { content: none; } }"] : []),
  ].join("\n");
};
