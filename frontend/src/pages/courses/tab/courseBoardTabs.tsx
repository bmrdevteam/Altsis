/**
 * 수업 화면에 끼우는 연결 보드의 탭(활동·문서·채팅, 자료 드라이브가 켜져 있으면 자료).
 * 탭의 키는 보드 화면과 같은 탭 키(boardTabs.ts)이고 이름은 사전에서 찾는다.
 * 옛 주소의 한글 해시(`#활동`)는 legacy로 받아 계속 열린다.
 * 수강 화면과 멘토링 화면이 같은 탭을 쓰도록 한곳에 둔다.
 */
import { ReactNode } from "react";
import i18n from "i18n";
import BoardDrive from "components/drive/BoardDrive";
import AltBoardView, {
  TAltBoardSurface,
} from "pages/boards/altBoard/AltBoardView";
import { BOARD_TAB, BOARD_TAB_LEGACY_NAME, TBoardTab } from "utils/boardTabs";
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

/** 연결 보드의 탭. 채팅과 자료는 켜져 있을 때만 넣는다. */
export const courseBoardTabs = (
  board: TBoard,
  chatEnabled: boolean,
  driveEnabled = false,
): TabItem[] => [
  boardTab(BOARD_TAB.activities, surfaceTab(board, BOARD_TAB.activities)),
  boardTab(BOARD_TAB.docs, surfaceTab(board, BOARD_TAB.docs)),
  ...(chatEnabled
    ? [boardTab(BOARD_TAB.chat, surfaceTab(board, BOARD_TAB.chat))]
    : []),
  ...(driveEnabled
    ? [boardTab(BOARD_TAB.materials, <BoardDrive boardId={board._id} />)]
    : []),
];
