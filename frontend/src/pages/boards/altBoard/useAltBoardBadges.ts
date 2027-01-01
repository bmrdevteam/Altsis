import { useCallback, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TBoard } from "types/board";
import { TAltForm } from "types/altForm";
import {
  getSchoolTodosCached,
  schoolTodosCacheKey,
  useTodosVersion,
} from "../schoolTodosCache";
import { markAllBoardChatRoomsRead } from "utils/markAllBoardChatRoomsRead";
import { getMyAltBoardRole, owesForm } from "./formAccess";
import { shouldShowUnsubmittedTodoForm } from "./weekdaySchedule";
import { boardBadgeTotal, isQuietNewMessage } from "./boardChatWorkspace";
import { BOARD_TAB, TBoardTab, boardTabOf } from "utils/boardTabs";

/**
 * 수업 탭 등 외부 Tab에 넘길 보드 뱃지(활동/문서/채팅)
 *
 * 지금 탭(activeTab)은 탭 키(utils/boardTabs.ts)로 받고, 배지도 탭 키로 돌려준다.
 * 옛 한글 이름으로 넘겨도 같은 탭으로 읽는다.
 *
 * 주의: useAPIv2()는 매 렌더마다 새 함수 참조를 만들므로
 * useCallback/useEffect 의존성에 API 객체를 넣지 않는다.
 */
export const useAltBoardBadges = (
  board: TBoard | null,
  options?: { chatEnabled?: boolean; activeTab?: string }
) => {
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();
  const { AltFormAPI, BoardChatAPI, PostAPI, AltSheetRowAPI } = useAPIv2();
  const [forms, setForms] = useState<TAltForm[]>([]);
  const [docsUnreadCount, setDocsUnreadCount] = useState(0);
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [gradeTodoCount, setGradeTodoCount] = useState(0);
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const activeTab: TBoardTab | null = boardTabOf(options?.activeTab);
  const activeTabRef = useRef<TBoardTab | null>(activeTab);
  /** 채팅 탭에서 읽음 처리한 뒤, 늦은 rooms 응답이 뱃지를 다시 올리지 못하게 */
  const chatReadEpochRef = useRef(0);
  const boardId = board?._id;
  const todosVersion = useTodosVersion();
  const currentSeasonId =
    currentRegistration?.season || currentSeason?._id || undefined;

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const chatEnabled = options?.chatEnabled !== false;

  const refresh = useCallback(() => {
    if (!boardId) return;
    AltFormAPI.RAltForms({ query: { board: boardId } })
      .then(({ forms: loaded }) => setForms(loaded))
      .catch(() => setForms([]));
    PostAPI.RPostUnreadCount({ query: { board: boardId } })
      .then(({ count }) => setDocsUnreadCount(count))
      .catch(() => setDocsUnreadCount(0));
    AltSheetRowAPI.RAltSheetRowPendingApprovals({
      query: { board: boardId },
    })
      .then(({ count }) => setPendingApprovalCount(count))
      .catch(() => setPendingApprovalCount(0));
    if (currentSchool?._id) {
      const key = schoolTodosCacheKey(currentSchool._id, currentSeasonId);
      getSchoolTodosCached(key, () =>
        AltSheetRowAPI.RAltSheetRowSchoolTodos({
          query: {
            school: currentSchool._id,
            ...(currentSeasonId ? { season: currentSeasonId } : {}),
          },
        })
      )
        .then(({ items }) => {
          setGradeTodoCount(
            (items || []).filter(
              (item) =>
                item.kind === "grade" && String(item.boardId) === String(boardId)
            ).length
          );
        })
        .catch(() => setGradeTodoCount(0));
    } else {
      setGradeTodoCount(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [boardId, currentSchool?._id, currentSeasonId]);

  useEffect(() => {
    if (!boardId) {
      setForms([]);
      setDocsUnreadCount(0);
      setPendingApprovalCount(0);
      setGradeTodoCount(0);
      setChatUnreadCount(0);
      return;
    }
    refresh();
  }, [boardId, refresh, todosVersion]); // 응답을 내거나 승인·채점하면 수를 다시 읽는다

  const markChatRead = useCallback(() => {
    if (!boardId) return;
    const epoch = ++chatReadEpochRef.current;
    setChatUnreadCount(0);
    markAllBoardChatRoomsRead({
      listRooms: () =>
        BoardChatAPI.RBoardChatRooms({ params: { boardId } }),
      markRoomRead: (roomId) =>
        BoardChatAPI.UBoardChatRead({
          params: { boardId, roomId },
        }),
    })
      .then(() => {
        if (chatReadEpochRef.current !== epoch) return;
        setChatUnreadCount(0);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [boardId]);

  // 해시로 채팅 탭 진입 시에도 읽음 처리 (클릭 onTabChange만으론 부족)
  useEffect(() => {
    if (!boardId || !chatEnabled) return;
    if (activeTab === BOARD_TAB.chat) {
      markChatRead();
    }
  }, [activeTab, boardId, chatEnabled, markChatRead]);

  // 채팅 unread: 보드당 1회 + 소켓 (목록 sync는 서버에서 제거)
  useEffect(() => {
    if (!currentUser || !boardId || !chatEnabled) {
      setChatUnreadCount(0);
      return;
    }

    let cancelled = false;
    const epochAtStart = chatReadEpochRef.current;

    BoardChatAPI.RBoardChatRooms({ params: { boardId } })
      .then(({ rooms }) => {
        if (cancelled) return;
        // 읽음 처리가 시작된 뒤의 응답은 무시 (레이스)
        if (chatReadEpochRef.current !== epochAtStart) return;
        if (activeTabRef.current === BOARD_TAB.chat) {
          setChatUnreadCount(0);
          return;
        }
        const total = boardBadgeTotal(rooms);
        setChatUnreadCount(total);
      })
      .catch(() => {
        if (!cancelled) setChatUnreadCount(0);
      });

    const socket = io(
      process.env.REACT_APP_SERVER_URL || window.location.origin,
      { path: "/io/chat", withCredentials: true }
    );

    socket.on("connect", () => {
      socket.emit("join", {
        academyId: currentUser.academyId,
        userId: currentUser.userId,
      });
    });

    socket.on("new_message", (data: { boardId?: string; muted?: boolean; message?: { content: string } }) => {
      if (isQuietNewMessage(data, currentUser?.userName)) return;
      if (data.boardId === boardId && activeTabRef.current !== BOARD_TAB.chat) {
        setChatUnreadCount((prev) => prev + 1);
      }
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [
    currentUser?.academyId,
    currentUser?.userId,
    boardId,
    chatEnabled,
  ]);

  const activityBadgeCount = (() => {
    const now = new Date();
  const schoolRole = currentRegistration?.role || null;
    const myRole = board
      ? getMyAltBoardRole(board, currentUser, schoolRole)
      : null;
    const unsubmitted = forms.filter((f) => {
      if (
        !owesForm(
          f,
          currentUser,
          myRole,
          schoolRole,
          board?.school || board?.schoolId
        )
      )
        return false;
      return shouldShowUnsubmittedTodoForm(f, now);
    }).length;
    return unsubmitted + pendingApprovalCount + gradeTodoCount;
  })();

  // 키는 탭 키(TBoardTab)
  const badges: Record<string, number> = {};
  if (activityBadgeCount > 0) badges[BOARD_TAB.activities] = activityBadgeCount;
  if (docsUnreadCount > 0) badges[BOARD_TAB.docs] = docsUnreadCount;
  if (chatEnabled && chatUnreadCount > 0) badges[BOARD_TAB.chat] = chatUnreadCount;

  return { badges, refresh, markChatRead };
};

export default useAltBoardBadges;
