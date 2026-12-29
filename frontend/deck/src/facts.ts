import {
  type ChartElement,
  getElementLink,
  getSlideLinks,
  getSlideNotes,
  getSlideTransition,
  type OpenedPptx,
  readHeaderFooter,
  type SlideElement,
} from "@genoffice/pptx-engine";

/** 쪽을 넘길 때의 움직임. 파일에는 더 많지만 발표 화면이 보이는 것만 고르게 한다. */
export const TURNS = ["none", "fade", "push", "wipe"] as const;
export type TTurn = (typeof TURNS)[number];
/** 링크가 가는 곳: 주소나 쪽 번호(0부터) */
export type TGoal = { url: string } | { page: number };
export const CHARTS = ["bar", "barStacked", "line", "area", "pie", "doughnut"] as const;
export type TChartKind = (typeof CHARTS)[number];
export type TChartData = { kind: TChartKind; title: string; categories: string[]; series: { name: string; values: number[] }[] };

/** 눌러 열어도 되는 주소. 받은 파일에는 실행되는 주소(javascript:)도 적혀 있을 수 있다 */
const OPENABLE = /^(?:https?:\/\/|mailto:|tel:)/i;
const goalOf = (target: ReturnType<typeof getElementLink>): TGoal | null => {
  if (target?.kind === "url") return OPENABLE.test(target.url) ? { url: target.url } : null;
  return target?.kind === "slide" ? { page: target.slideIndex } : null;
};
const has = <T extends string>(list: readonly T[], value: string): value is T => (list as readonly string[]).includes(value);

export type TPageFacts = { notes: string; turn: TTurn; links: { id: string; goal: TGoal }[] };

export const readNotes = ({ archive, deck }: OpenedPptx, page: number): string => {
  const slide = deck.slides[page];
  return slide ? getSlideNotes(archive, slide.path) : "";
};
export const readTurn = ({ deck }: OpenedPptx, page: number): TTurn => {
  const slide = deck.slides[page];
  const kind = slide ? getSlideTransition(slide) : "none";
  // 보일 줄 모르는 움직임은 부드럽게 바꾼다
  return has(TURNS, kind) ? kind : "fade";
};
export const footerOf = ({ deck }: OpenedPptx, page: number) => (deck.slides[page] ? readHeaderFooter(deck.slides[page]!) : null);
/** 쪽의 요소마다 걸린 링크 */
export const readLinks = (opened: OpenedPptx, page: number) =>
  getSlideLinks(opened, page).flatMap(({ elementId, target }) => {
    const goal = goalOf(target);
    return goal ? [{ id: elementId, goal }] : [];
  });

const isOurChart = (element: SlideElement | undefined): element is ChartElement =>
  element?.type === "chart" && element.descr === "aislides-chart";
/** 여기서 넣은 차트의 자료. 다른 프로그램에서 만든 차트는 다시 그리면 모습을 잃으므로 고치지 않는다. */
export const readChart = (element: SlideElement | undefined): TChartData | null => {
  if (!isOurChart(element)) return null;
  const { chart } = element;
  const kind = chart.kind === "pie" && (chart.holePct ?? 0) > 0 ? "doughnut" : chart.kind === "bar" && chart.grouping === "stacked" ? "barStacked" : chart.kind;
  return {
    kind: has(CHARTS, kind) ? kind : "bar",
    title: chart.title ?? "",
    categories: [...chart.categories],
    series: chart.series.map(({ name, values }) => ({ name: name ?? "", values: values.map((value) => value ?? 0) })),
  };
};
