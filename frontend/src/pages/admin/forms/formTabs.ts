/**
 * 양식 관리 화면의 탭. 주소 해시는 예전부터 한국어 이름(`#출력`)이고, 이미 나간 링크와 Alter가 읽는 화면 이름이
 * 그 이름을 쓰므로 화면 언어와 무관하게 그대로 둔다. 화면에 보이는 이름만 사전(admin:forms.type.*, admin:forms.tab.*)에서 찾는다.
 */
import { decodeTabHash } from "components/tab/tabItems";

/** 탭의 주소 해시 이름(화면 문구 아님) */
export const FORM_TAB_HASH = {
  timetable: "시간표",
  syllabus: "강의계획서",
  print: "출력",
  all: "전체",
  archived: "보관됨",
} as const;

export type TFormTab = keyof typeof FORM_TAB_HASH;

const FORM_TABS = Object.keys(FORM_TAB_HASH) as TFormTab[];

/** 주소의 해시(`#출력`)가 가리키는 탭. 양식 탭이 아니면 null. */
export const formTabOfHash = (hash: string): TFormTab | null => {
  const name = decodeTabHash(hash);
  return FORM_TABS.find((tab) => FORM_TAB_HASH[tab] === name) ?? null;
};

/** 새 양식을 만들 때 그 탭이 고르는 종류. 전체·보관됨 탭은 기타. */
export const newFormTypeOf = (tab: TFormTab | null) =>
  tab === "timetable" || tab === "syllabus" || tab === "print" ? tab : "other";

/** 그 종류 양식이 보이는 목록 탭의 주소. 편집기에서 돌아갈 때 쓴다. 기타 양식은 전체 탭에만 있다. */
export const formListPath = (type: string): string => {
  const tab = type in FORM_TAB_HASH && type !== "archived" ? (type as TFormTab) : "all";
  return `/admin/forms#${FORM_TAB_HASH[tab]}`;
};

/** Alter가 읽는 화면 문맥(화면 문구 아님): 양식 목록의 이름과 열린 탭 이름. */
export const FORM_LIST_ALTER_LABEL = "양식 목록";
export const formTabAlterName = (hash: string): string =>
  decodeTabHash(hash) || FORM_TAB_HASH.timetable;
