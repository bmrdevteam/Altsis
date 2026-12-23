/**
 * 수업 화면의 탭 키. 주소 해시와 비교에는 이 키를 쓰고, 화면에 보이는 이름은 사전(courses:listTab·courses:tab)에서 찾는다.
 *
 * 예전에는 탭 이름(「담당 수업」「평가」 등)이 곧 주소 해시였다. 이미 나간 알림·목표·Alter 링크는
 * 그 이름을 쓰므로 탭마다 옛 이름을 legacy로 넘겨 계속 열리게 하고(components/tab/tabItems.ts),
 * 주소를 직접 읽는 곳은 courseListTabOf·courseTabOf로 새 키와 옛 이름을 둘 다 받는다.
 */
import { ReactNode } from "react";
import i18n from "i18n";
import { TabItem, decodeTabHash } from "components/tab/tabItems";
import { LEGACY_RECORDS_HASH, TBoardTab, boardTabOf } from "utils/boardTabs";

/** 수업 메뉴 첫 화면(`/courses`)의 탭 */
export const COURSE_LIST_TAB = {
  timetable: "timetable",
  enrolled: "enrolled",
  created: "created",
  mentoring: "mentoring",
} as const;
export type TCourseListTab = (typeof COURSE_LIST_TAB)[keyof typeof COURSE_LIST_TAB];

export const COURSE_LIST_TAB_LEGACY_NAME: Record<TCourseListTab, string> = {
  timetable: "시간표",
  enrolled: "수강 현황",
  created: "개설 수업",
  mentoring: "담당 수업",
};

/** 수업 하나를 연 화면(수강·담당)의 탭. 연결 보드의 탭(활동·문서·채팅·자료)은 boardTabs.ts의 키를 쓴다. */
export const COURSE_TAB = {
  syllabus: "syllabus",
  users: "users",
  evaluation: "evaluation",
  board: "board",
} as const;
export type TCourseTab = (typeof COURSE_TAB)[keyof typeof COURSE_TAB];

export const COURSE_TAB_LEGACY_NAME: Record<TCourseTab, string> = {
  syllabus: "계획서",
  users: "사용자",
  evaluation: "평가",
  board: "보드",
};

const byName = <T extends string>(legacy: Record<T, string>) =>
  new Map<string, T>(
    (Object.keys(legacy) as T[]).flatMap((tab) => [
      [tab, tab] as [string, T],
      [legacy[tab], tab] as [string, T],
    ])
  );
const LIST_BY_NAME = byName(COURSE_LIST_TAB_LEGACY_NAME);
const COURSE_BY_NAME = byName(COURSE_TAB_LEGACY_NAME);

/** 수업 화면의 탭 하나: 키는 주소·비교용, 이름은 사전에서, legacy는 예전 주소의 해시 이름. */
export const courseTab = (key: TCourseTab, element: ReactNode): TabItem => ({
  key,
  label: i18n.t(`courses:tab.${key}`),
  element,
  legacy: [COURSE_TAB_LEGACY_NAME[key]],
});

/** 주소의 해시(`#mentoring`, `#담당 수업`)를 첫 화면의 탭 키로. 그 탭이 아니면 null. */
export const courseListTabOfHash = (hash: string): TCourseListTab | null =>
  LIST_BY_NAME.get(decodeTabHash(hash).trim()) ?? null;

/** 주소의 해시(`#evaluation`, `#평가`, `#활동`)를 수업 화면의 탭 키로. 모르는 해시는 있는 그대로. */
export const courseTabOfHash = (hash: string): TCourseTab | TBoardTab | string => {
  const name = decodeTabHash(hash);
  return COURSE_BY_NAME.get(name) ?? boardTabOf(name) ?? name;
};

/** 없어진 「기록」 탭의 옛 해시인가. 활동 탭으로 넘긴다. */
export const isLegacyRecordsTab = (name: string): boolean => name === LEGACY_RECORDS_HASH;

/** 첫 화면의 탭 주소: `/courses#<key>` */
export const courseListPath = (tab: TCourseListTab): string => `/courses#${tab}`;
