/**
 * 사용자 조회 화면의 탭 키. 주소 해시와 비교에는 이 키를 쓰고, 화면에 보이는 이름은 사전에서 찾는다.
 *
 * 예전에는 탭 이름(「시간표」 등)이 곧 객체 키이자 주소 해시였다. 옛 주소는 탭마다 legacy로 넘겨 계속 열린다
 * (components/tab/tabItems.ts). Alter에 넘기는 탭 이름(tabLabel)은 화면 언어와 무관하게 이 한국어 이름 그대로다.
 */
import { decodeTabHash } from "components/tab/tabItems";

export const USER_SEARCH_TAB = {
  schedule: "schedule",
  timetable: "timetable",
  enrolled: "enrolled",
  created: "created",
  mentoring: "mentoring",
} as const;
export type TUserSearchTab = (typeof USER_SEARCH_TAB)[keyof typeof USER_SEARCH_TAB];

/** 옛 주소의 해시 이름이자 Alter가 읽는 탭 이름(화면 문구 아님). */
export const USER_SEARCH_TAB_KO_NAME: Record<TUserSearchTab, string> = {
  schedule: "일정",
  timetable: "시간표",
  enrolled: "수강 현황",
  created: "개설 수업",
  mentoring: "담당 수업",
};

/** 화면에 보이는 이름의 사전 키. 수업 목록 탭과 같은 이름은 그 사전(courses:listTab)을 쓴다. */
export const USER_SEARCH_TAB_LABEL_KEY = {
  schedule: "pages:userSearchResult.tab.schedule",
  timetable: "courses:listTab.timetable",
  enrolled: "courses:listTab.enrolled",
  created: "courses:listTab.created",
  mentoring: "courses:listTab.mentoring",
} as const;

const BY_NAME = new Map<string, TUserSearchTab>(
  (Object.keys(USER_SEARCH_TAB_KO_NAME) as TUserSearchTab[]).flatMap((tab) => [
    [tab, tab] as [string, TUserSearchTab],
    [USER_SEARCH_TAB_KO_NAME[tab], tab] as [string, TUserSearchTab],
  ])
);

/** 주소의 해시(`#timetable`, `#시간표`)를 탭 키로. 비었거나 모르는 해시는 첫 탭(일정). */
export const userSearchTabOfHash = (hash: string): TUserSearchTab =>
  BY_NAME.get(decodeTabHash(hash).trim()) ?? USER_SEARCH_TAB.schedule;
