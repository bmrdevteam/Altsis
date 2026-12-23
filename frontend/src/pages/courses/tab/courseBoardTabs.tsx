/**
 * 수업 화면에 끼우는 연결 보드의 탭(활동·문서·채팅·자료).
 * 탭의 키는 보드 화면과 같은 탭 키(boardTabs.ts)이고 이름은 사전에서 찾는다.
 * 옛 주소의 한글 해시(`#활동`)와 바깥 코드가 아직 쓰는 옛 이름은 legacy로 받아 계속 열린다.
 * 수강 화면과 멘토링 화면이 같은 탭을 쓰도록 한곳에 둔다.
 */
import { ReactNode } from "react";
import i18n from "i18n";
import AltBoardView, {
  TAltBoardSurface,
} from "pages/boards/altBoard/AltBoardView";
import { BOARD_TAB, BOARD_TAB_LEGACY_NAME, TBoardTab, boardTabOf } from "utils/boardTabs";
import BoardMaterialsTab from "pages/boards/altBoard/BoardMaterialsTab";
import { TabItem } from "components/tab/tabItems";
import { TBoard } from "types/board";

const surfaceTab = (board: TBoard, surface: TAltBoardSurface) => (
  <div style={{ marginTop: "8px" }}>
    <AltBoardView board={board} embedded surface={surface} />
  </div>
);

const boardTab = (key: TBoardTab, element: ReactNode): TabItem => ({
  key,
  label: i18n.t(`boards:tab.${key}`),
  element,
  legacy: [BOARD_TAB_LEGACY_NAME[key]],
});

/** 연결 보드의 탭. 채팅은 켜져 있을 때만 넣는다. */
export const courseBoardTabs = (board: TBoard, chatEnabled: boolean): TabItem[] => [
  boardTab(BOARD_TAB.activities, surfaceTab(board, BOARD_TAB.activities)),
  boardTab(BOARD_TAB.docs, surfaceTab(board, BOARD_TAB.docs)),
  ...(chatEnabled ? [boardTab(BOARD_TAB.chat, surfaceTab(board, BOARD_TAB.chat))] : []),
  boardTab(BOARD_TAB.materials, <BoardMaterialsTab boardId={board._id} />),
];

/**
 * 배지 훅(useAltBoardBadges)은 아직 옛 탭 이름으로 지금 탭을 받고 배지를 돌려준다.
 * 수업 화면은 탭 키를 쓰므로 드나들 때 바꿔 준다.
 */
export const boardBadgeTabName = (tab: string): string => {
  const key = boardTabOf(tab);
  return key ? BOARD_TAB_LEGACY_NAME[key] : tab;
};
export const boardBadgesByKey = (badges: Record<string, number>): Record<string, number> =>
  Object.fromEntries(Object.entries(badges).map(([name, count]) => [boardTabOf(name) ?? name, count]));
