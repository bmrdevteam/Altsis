/**
 * 견본: 내용(contents/)과 스타일(looks.ts)을 따로 두고, 고른 둘을 render/가 네 가지 문서로 그린다.
 * 내용은 스타일을 모르고, 스타일은 내용을 모른다. 그래서 어느 내용에나 어느 스타일이든 입힐 수 있다.
 */
import type { TEditorMode } from "components/editorModes/editorModes";

/** 견본에 적는 날. 요일이 늘 맞고 주말을 피한다(sampleContext.ts). */
export type TSampleDay = {
  /** 2026-03-12 */
  key: string;
  /** 2026년 3월 12일(목) */
  full: string;
  /** 3월 12일(목) */
  short: string;
  /** 3/12(목) */
  brief: string;
  month: number;
};
export type TSampleContext = {
  school: string;
  year: number;
  /** 오늘부터 며칠 뒤쯤(주말이면 다음 월요일) */
  day: (after: number) => TSampleDay;
};

/** 글 안의 **굵게** 표시만 쓴다 */
export type TDocBlock =
  | { kind: "text"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "facts"; rows: [label: string, value: string][]; /** 표로 적은 것이면 그 표 */ html?: string }
  | { kind: "table"; head: string[]; rows: string[][]; /** 칸 너비(px). 0인 칸들이 남는 너비를 나눠 쓴다(휴대폰에서도 읽히게 하나보다 많이 둔다) */ widths: number[]; center?: number[] }
  | { kind: "list"; items: string[] }
  | { kind: "note"; title: string; lines: string[] }
  | { kind: "cards"; items: { title: string; text: string }[] }
  | { kind: "slip"; title: string; lead: string; rows: [label: string, value: string][]; ask: string }
  | { kind: "sign"; date: string; from: string }
  /** 스타일을 입힐 줄 모르는 덩어리. 글 그대로 둔다(문서 템플릿) */
  | { kind: "raw"; markdown: string };

export type TDocContent = {
  /** 문서의 갈래. 「가정통신문」 */
  kicker: string;
  title: string;
  /** 제목 곁의 짧은 사실. 받는 이·날짜·번호 */
  meta: string[];
  blocks: TDocBlock[];
};

/** 시트의 칸. 수식은 처음 보이는 값(v)을 함께 적는다 */
export type TSheetCell = string | number | null | { f: string; /** 셈하기 전이면 없다 */ v?: number | string };
export type TSheetColumn = {
  label: string;
  width: number;
  /** 표시: 글(왼쪽)·가운데 글·수·백분율·돈 */
  kind?: "text" | "center" | "number" | "percent" | "money";
};
export type TSheetPage = {
  name: string;
  title: string;
  sub: string;
  /** 제목 아래의 요약 칸 */
  figures?: { label: string; value: TSheetCell; kind?: TSheetColumn["kind"] }[];
  columns: TSheetColumn[];
  rows: TSheetCell[][];
  total?: TSheetCell[];
  /** 합계 줄 아래 한 줄 더(반 평균) */
  total2?: TSheetCell[];
  /** 첫 칸을 줄 이름처럼 칠한다 */
  rowHead?: boolean;
  /** 줄 높이 */
  tall?: number;
};
export type TSheetContent = { pages: TSheetPage[] };

export type TItem = { title: string; text: string };
export type TSlidePage =
  | { kind: "cover"; kicker: string; title: string; sub: string; foot: string }
  | { kind: "agenda"; title: string; items: TItem[] }
  | { kind: "statement"; kicker: string; title: string; text: string }
  | { kind: "points"; title: string; lead?: string; items: TItem[] }
  | { kind: "steps"; title: string; items: TItem[] }
  | { kind: "figures"; title: string; items: { value: string; label: string; text: string }[] }
  | { kind: "compare"; title: string; sides: { title: string; items: string[] }[] }
  | { kind: "table"; title: string; rows: string[][] }
  | { kind: "end"; title: string; text: string; foot: string };
export type TDeckContent = { pages: TSlidePage[] };

/** 사진 자리에 찾아 넣는 그림. picture는 서버가 찾은 번호, find는 찾은 낱말(대체 글로 쓴다). 견본과 찾지 못한 자리에는 없다 */
export type TSitePhoto = { find?: string; picture?: string };
export type TSiteBlock =
  | { kind: "hero"; kicker: string; title: string; text: string; go?: string; more?: string }
  | { kind: "figures"; items: { value: string; label: string }[] }
  | { kind: "cards"; kicker: string; title: string; items: TItem[] }
  | ({ kind: "story"; kicker: string; title: string; text: string[]; photo: string; flip?: boolean } & TSitePhoto)
  | { kind: "steps"; kicker: string; title: string; items: { when: string; title: string; text: string }[] }
  | { kind: "gallery"; kicker: string; title: string; items: (TItem & TSitePhoto)[] }
  | { kind: "faq"; kicker: string; title: string; items: { q: string; a: string }[] }
  | { kind: "facts"; kicker: string; title: string; rows: [label: string, value: string][] }
  | { kind: "quote"; text: string; by: string }
  | { kind: "call"; title: string; text: string; go: string };
export type TSiteContent = {
  name: string;
  menu: [label: string, target: number][];
  blocks: TSiteBlock[];
  foot: string;
};

/** 웹앱이 읽는 표. 편집 화면에서 글로 고친다(코드를 만지지 않는다) */
export type TAppTable = { id: string; title: string; head: string[]; rows: string[][] };
export type TAppContent = {
  name: string;
  /** 머리 줄 오른쪽 */
  side?: string;
  data: TAppTable[];
  /** 화면. 짜임은 css에, 움직임은 script에 적는다(render/app.ts의 도구를 쓴다) */
  html: string;
  css: string;
  script: string;
  foot: string;
};

/** 견본의 이름표. 화면의 이름과 한 줄 설명을 사전(boards:sample)에서 이것으로 찾는다 */
export type TSampleId =
  | "letter-trip"
  | "letter-counsel"
  | "letter-meeting"
  | "letter-vacation"
  | "letter-festival"
  | "paper-project"
  | "paper-minutes"
  | "paper-news"
  | "sheet-scores"
  | "sheet-attendance"
  | "sheet-budget"
  | "sheet-timetable"
  | "sheet-year"
  | "sheet-counsel"
  | "deck-parents"
  | "deck-lesson"
  | "deck-project"
  | "deck-school"
  | "deck-meeting"
  | "site-school"
  | "site-admission"
  | "site-festival"
  | "site-class"
  | "site-portfolio"
  | "site-club"
  | "app-timer"
  | "app-picker"
  | "app-teams"
  | "app-vote"
  | "app-score"
  | "app-quiz"
  | "app-board"
  | "app-bingo"
  | "app-memory"
  | "app-story"
  | "app-cards"
  | "app-lab"
  | "app-chart"
  | "app-timeline"
  | "app-today"
  | "app-seats";

type TOf<Mode extends TEditorMode, Content> = {
  id: TSampleId;
  mode: Mode;
  app?: undefined;
  group: TSampleGroup;
  make: (context: TSampleContext) => Content;
};
export type TSampleGroup = "letter" | "lesson" | "work" | "class" | "school" | TAppGroup;
export type TAppGroup = "run" | "play" | "study" | "room";
/** 웹앱은 홈페이지(HTML)로 저장된다. 스타일은 skins.ts의 것을 입힌다 */
export type TAppSample = {
  id: TSampleId;
  mode: "site";
  app: true;
  group: TAppGroup;
  make: (context: TSampleContext) => TAppContent;
};
export type TSample = TOf<"document", TDocContent> | TOf<"sheet", TSheetContent> | TOf<"slides", TDeckContent> | TOf<"site", TSiteContent> | TAppSample;
