/** 들어갈 수 없는 보드의 결재 창(주소의 approvalBoard·approval). 창을 닫으면 할 일 목록으로 돌아온다 */
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import i18n from "i18n";
import { useAppNavigate } from "hooks/useAppNavigate";
import PendingApprovalsPanel from "./altBoard/PendingApprovalsPanel";
import { BOARD_LIST_TAB } from "./boardListTabs";

const OutsideApproval = () => {
  const navigate = useAppNavigate();
  const { search } = useLocation();
  const query = new URLSearchParams(search);
  const board = query.get("approvalBoard");
  const row = query.get("approval");
  const close = (found: boolean) => {
    if (!found) window.alert(i18n.t("boards:todo.outsideGone"));
    navigate(`/boards#${BOARD_LIST_TAB.todos}`, { replace: true });
  };
  useEffect(() => {
    if (board && !row) navigate(`/boards#${BOARD_LIST_TAB.todos}`, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만 본다
  }, [board, row]);
  if (!board || !row) return null;
  return <PendingApprovalsPanel key={`${board}:${row}`} boardId={board} openRowId={row} onlyPopup onPopupClosed={close} />;
};

export default OutsideApproval;
