/**
 * 양식 관리 화면의 탭 키. 주소 해시와 비교에는 이 키를 쓰고, 화면에 보이는 이름은 사전(admin:forms.tab.<key>)에서 찾는다.
 * 예전에는 탭 이름(「시간표」 등)이 곧 주소 해시였다. 이미 나간 링크가 계속 열리도록 옛 이름도 받는다.
 */
import { decodeTabHash } from "components/tab/tabItems";

/** 옛 주소의 해시 이름 */
export const FORM_TAB_LEGACY = {
  timetable: ["시간표"],
  syllabus: ["강의계획서"],
  print: ["출력"],
  all: ["전체"],
  archived: ["보관됨"],
} as const;

export type TFormTab = keyof typeof FORM_TAB_LEGACY;

const FORM_TABS = Object.keys(FORM_TAB_LEGACY) as TFormTab[];

/** 주소의 해시(`#print`, `#출력`)를 탭 키로. 양식 탭이 아니면 null. */
export const formTabOfHash = (hash: string): TFormTab | null => {
  const name = decodeTabHash(hash);
  return (
    FORM_TABS.find(
      (tab) =>
        tab === name || (FORM_TAB_LEGACY[tab] as readonly string[]).includes(name)
    ) ?? null
  );
};

/** 새 양식을 만들 때 그 탭이 고르는 종류. 전체·보관됨 탭은 기타. */
export const newFormTypeOf = (tab: TFormTab | null) =>
  tab === "timetable" || tab === "syllabus" || tab === "print" ? tab : "other";

/** Alter가 읽는 화면 문맥(화면 문구 아님): 양식 목록의 이름과 열린 탭 이름. 화면 언어와 무관하게 같다. */
export const FORM_LIST_ALTER_LABEL = "양식 목록";
export const formTabAlterName = (hash: string): string =>
  FORM_TAB_LEGACY[formTabOfHash(hash) ?? "timetable"][0];
