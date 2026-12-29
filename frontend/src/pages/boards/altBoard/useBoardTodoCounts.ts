import { useCallback, useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import { getSchoolTodosCached, schoolTodosCacheKey, useTodosVersion } from "pages/boards/schoolTodosCache";

/**
 * 보드 「활동」 탭 수의 결재 대기·채점 대기를 한곳에서 읽는다(#2663).
 * 채점 대기를 활동 목록이 떠야만 읽어 기록·응답 화면을 바로 열면 수가 달랐고, 승인·채점 뒤에도 다시 읽지 않았다.
 * 보드가 바뀔 때와 할 일 신호(todosChanged)가 올 때 다시 읽는다. 활동 목록도 같은 값을 넘길 수 있게 setter를 내준다.
 */
export const useBoardTodoCounts = (boardId: string) => {
  const { AltSheetRowAPI } = useAPIv2();
  const { currentSchool, currentRegistration, currentSeason } = useAuth();
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [gradeTodoCount, setGradeTodoCount] = useState(0);
  const version = useTodosVersion();
  const seasonId = currentRegistration?.season || currentSeason?._id || undefined;
  const reload = useCallback(() => {
    AltSheetRowAPI.RAltSheetRowPendingApprovals({ query: { board: boardId } })
      .then(({ count }) => setPendingApprovalCount(count))
      .catch(() => setPendingApprovalCount(0));
    if (!currentSchool?._id) return;
    const school = currentSchool._id;
    getSchoolTodosCached(schoolTodosCacheKey(school, seasonId), () =>
      Promise.resolve().then(() => AltSheetRowAPI.RAltSheetRowSchoolTodos({ query: { school, ...(seasonId ? { season: seasonId } : {}) } }))
    )
      .then(({ items }) => setGradeTodoCount((items || []).filter((item) => item.kind === "grade" && String(item.boardId) === String(boardId)).length))
      .catch(() => setGradeTodoCount(0));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- API 객체는 렌더마다 새로 만든다
  }, [boardId, currentSchool?._id, seasonId]);
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);
  return { pendingApprovalCount, setPendingApprovalCount, gradeTodoCount, setGradeTodoCount, reload };
};
