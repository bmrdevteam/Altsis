/**
 * 보드 화면의 탭 키. 주소 해시와 비교에는 이 키를 쓰고, 화면에 보이는 이름은 사전(boards:tab.<key>)에서 찾는다.
 *
 * 예전에는 탭 이름(「활동」 등)이 곧 주소 해시였다. 이미 나간 알림·푸시·즐겨찾기 링크는
 * 그 이름을 쓰므로, 주소를 읽는 곳은 boardTabOf로 새 키와 옛 이름을 둘 다 받는다.
 * 수업 화면에 끼운 보드 탭은 아직 옛 이름을 키로 쓴다(수업 화면을 전환할 때 함께 옮긴다).
 */
import { decodeTabHash } from "components/tab/tabItems";

export const BOARD_TAB = {
  activities: "activities",
  docs: "docs",
  chat: "chat",
  materials: "materials",
} as const;

export type TBoardTab = (typeof BOARD_TAB)[keyof typeof BOARD_TAB];

/**
 * 보드 화면에 실제로 있는 탭. `materials`는 이제 탭이 아니다(자료는 보드 메인의 탭으로 옮겼다).
 * 키와 옛 이름은 이미 나간 `#materials`·`#자료` 주소를 알아보고 보드 메인으로 넘기려고 남겨 둔다.
 */
export type TAltBoardSurface = Exclude<TBoardTab, "materials">;

/** 옛 주소의 해시 이름이자, 수업 화면이 아직 쓰는 탭 이름. */
export const BOARD_TAB_LEGACY_NAME: Record<TBoardTab, string> = {
  activities: "활동",
  docs: "문서",
  chat: "채팅",
  materials: "자료",
};

const BY_NAME = new Map<string, TBoardTab>(
  (Object.keys(BOARD_TAB_LEGACY_NAME) as TBoardTab[]).flatMap((tab) => [
    [tab, tab] as [string, TBoardTab],
    [BOARD_TAB_LEGACY_NAME[tab], tab] as [string, TBoardTab],
  ])
);

/** 새 키나 옛 이름을 탭 키로. 보드 탭이 아니면 null. */
export const boardTabOf = (name: string | null | undefined): TBoardTab | null =>
  (name && BY_NAME.get(name)) || null;

/** 주소의 해시(`#activities`, `#활동`)를 탭 키로. */
export const boardTabOfHash = (hash: string): TBoardTab | null =>
  boardTabOf(decodeTabHash(hash));

/** 보드 화면 주소인가(`…/boards/<id>`). 수업 화면 등 다른 곳에 끼운 보드가 아니다. */
export const isBoardPath = (pathname: string): boolean =>
  /\/boards\/[^/]+/.test(pathname || "");

/**
 * 그 주소에서 탭을 가리키는 해시 이름(`#` 없이).
 * 보드 화면은 새 키, 그 밖(수업 화면)은 아직 옛 이름이다.
 */
export const boardTabNameAt = (pathname: string, tab: TBoardTab): string =>
  isBoardPath(pathname) ? tab : BOARD_TAB_LEGACY_NAME[tab];

/** 보드 화면의 탭 주소: `/boards/<id>?…#<key>` */
export const boardTabPath = (
  boardId: string,
  tab: TBoardTab,
  search = ""
): string => `/boards/${boardId}${search}#${tab}`;

/** 없어진 탭의 옛 해시(`#양식`, `#기록`). 활동 탭으로 넘긴다. */
const LEGACY_ACTIVITY_HASHES: readonly string[] = ["양식", "기록"];
export const LEGACY_RECORDS_HASH = "기록";

export const isLegacyActivityHash = (name: string): boolean =>
  LEGACY_ACTIVITY_HASHES.includes(name);

/** 수업 화면에서 그 보드 탭을 가리키는 이름(수업 화면의 탭은 아직 옛 이름이 키다). */
export const courseBoardTabName = (tab: TBoardTab): string =>
  BOARD_TAB_LEGACY_NAME[tab];
