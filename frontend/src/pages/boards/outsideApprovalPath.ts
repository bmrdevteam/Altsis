import { BOARD_LIST_TAB } from "./boardListTabs";

/** 들어갈 수 없는 보드의 결재: 보드 목록의 「할 일」에서 결재 창만 연다(OutsideApproval) */
export const outsideApprovalPath = (boardId: string, rowId: string) =>
  `/boards?approvalBoard=${encodeURIComponent(boardId)}&approval=${encodeURIComponent(rowId)}#${BOARD_LIST_TAB.todos}`;

/**
 * 보드를 열지 못했을 때 갈 결재 창. 알림, 푸시, Alter의 링크는 모두 보드 주소라 여기 한 곳에서 돌린다.
 * 권한 문제가 아니거나 주소에 응답이 없으면 null(보통의 오류로 알린다).
 */
export const approvalInsteadOfBoard = (status: number | undefined, boardId: string, search: string): string | null => {
  const query = new URLSearchParams(search);
  const row = query.get("row") || query.get("approval");
  return status === 403 && row ? outsideApprovalPath(boardId, row) : null;
};
