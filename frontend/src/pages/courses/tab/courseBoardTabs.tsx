/**
 * 수업 화면에 끼우는 연결 보드의 탭(활동·문서·채팅·자료).
 * 수강 화면과 멘토링 화면이 같은 탭을 쓰도록 한곳에 둔다.
 */
import { ReactNode } from "react";
import AltBoardView, {
  TAltBoardSurface,
} from "pages/boards/altBoard/AltBoardView";
import BoardMaterialsTab from "pages/boards/altBoard/BoardMaterialsTab";
import { TBoard } from "types/board";

const surfaceTab = (board: TBoard, surface: TAltBoardSurface) => (
  <div style={{ marginTop: "8px" }}>
    <AltBoardView board={board} embedded surface={surface} />
  </div>
);

/** 연결 보드의 탭. 채팅은 켜져 있을 때만 넣는다. */
export const courseBoardTabs = (
  board: TBoard,
  chatEnabled: boolean,
): Record<string, ReactNode> => ({
  활동: surfaceTab(board, "활동"),
  문서: surfaceTab(board, "문서"),
  ...(chatEnabled ? { 채팅: surfaceTab(board, "채팅") } : {}),
  자료: <BoardMaterialsTab boardId={board._id} />,
});
