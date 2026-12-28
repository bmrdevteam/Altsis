/** 지금 학교에서 이 종류의 템플릿을 넣을 수 있는 보드들. null이면 불러오는 중 */
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TBoard } from "types/board";
import { TTemplateKind } from "types/template";
import { canManageActivities, canWriteBoard } from "utils/boardAccess";

const useMyBoards = (kind: TTemplateKind): TBoard[] | null => {
  const { currentUser, currentSchool, currentSeason, currentRegistration } = useAuth();
  const { BoardAPI } = useAPIv2();
  const [boards, setBoards] = useState<TBoard[] | null>(null);

  useEffect(() => {
    let live = true;
    if (!currentSchool?._id) {
      setBoards([]);
      return undefined;
    }
    const season = currentRegistration?.season || currentSeason?._id;
    BoardAPI.RBoards({ query: { school: currentSchool._id, ...(season ? { season } : {}) } })
      .then((found) => live && setBoards(found.boards))
      .catch((err) => {
        if (!live) return;
        setBoards([]);
        ALERT_ERROR(err);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 창을 열 때 한 번 읽는다
  }, []);

  if (!boards) return null;
  return boards.filter((board) =>
    kind === "boardActivity"
      ? canManageActivities(board, currentUser, currentRegistration?.role)
      : canWriteBoard(board, currentUser),
  );
};

export default useMyBoards;
