import { useState, useEffect, useCallback, useRef, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { BOARD_TAB, courseBoardTabName } from "utils/boardTabs";
import { useSearchParams, useLocation } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import { TBoard, TMemberUser } from "types/board";
import { TChatRoom } from "types/chat";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import BoardChatTab from "./BoardChatTab";
import { lastBoardChatRoom, useRememberedBoardChatRoom } from "./useBoardChatDraft";
import BoardChatMemberSidebar from "./BoardChatMemberSidebar";
import BoardChatDockedSidebar from "./BoardChatDockedSidebar";
import BoardDMPanel from "./BoardDMPanel";
import BoardTeamRoomCreateModal from "./BoardTeamRoomCreateModal";
import { openChatPanel } from "utils/chatPanelEvents";
import { FullscreenIcon } from "layout/navbar/chatUi/PanelIcons";
import { getMyAltBoardRole } from "./formAccess";
import { isSchoolManager } from "utils/schoolManager";
import { useTheme } from "contexts/themeContext";
import style from "./boardChatContainer.module.scss";

type Props = {
  board: TBoard;
  onNewMessage?: () => void;
  /** 처음 열 방(상단바 메시지 창에서 고른 방). 바뀌면 그 방으로 옮긴다. */
  initialRoomId?: string;
  /** 상단바 메시지 창 안에 그릴 때: 전체 화면 버튼은 창 머리글에 있다 */
  inPanel?: boolean;
  headerActions?: ReactNode;
};

/** 이 너비 이상이면 목록을 서랍 대신 왼쪽 열로 */
const DOCK_MIN_WIDTH = 900;

const BoardChatContainer = ({ board, onNewMessage, initialRoomId, inPanel, headerActions }: Props) => {
  const { t } = useTranslation("boards");
  const { currentUser, currentRegistration, currentSeason } = useAuth();
  const { BoardAPI, BoardChatAPI } = useAPIv2();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useAppNavigate();
  const deepLinkHandledRef = useRef<string | null>(null);
  /** 채팅 탭 진입 직후 서버 unread가 사이드바에 다시 뜨지 않게 (첫 load만) */
  const suppressEnterUnreadRef = useRef(true);

  const [socket, setSocket] = useState<Socket | null>(null);
  const [members, setMembers] = useState<TMemberUser[]>([]);
  const [rooms, setRooms] = useState<TChatRoom[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [chatMode, setChatMode] = useState<"group" | "dm">("group");
  const [showCreateModal, setShowCreateModal] = useState(false);

  // DM state
  const [dmRoomId, setDmRoomId] = useState<string | null>(null);
  const [dmPartner, setDmPartner] = useState<TMemberUser | null>(null);
  const [navOpen, setNavOpen] = useState(false);

  // 모던 + 넓은 화면: 방·멤버 목록을 왼쪽 열로 항상 표시
  const { designStyle } = useTheme();
  const containerRef = useRef<HTMLDivElement>(null);
  const [isWide, setIsWide] = useState(false);
  const docked = designStyle === "modern" && isWide;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const measure = () => setIsWide(el.clientWidth >= DOCK_MIN_WIDTH);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (docked) setNavOpen(false);
  }, [docked]);

  const schoolRole = currentRegistration?.role || null;
  const myRole = getMyAltBoardRole(board, currentUser, schoolRole);
  const schoolMgr = isSchoolManager(
    currentUser,
    board.school || board.schoolId
  );

  const canManageRooms =
    schoolMgr ||
    (board.creator != null &&
      String(board.creator) === String(currentUser?._id)) ||
    myRole === "admin" ||
    myRole === "writer";

  const clearLocalUnreads = useCallback(() => {
    setRooms((prev) => prev.map((r) => ({ ...r, unreadCount: 0 })));
  }, []);

  const [roomsFailed, setRoomsFailed] = useState(false);
  const loadRooms = useCallback(async () => {
    if (!board._id) return;
    setRoomsFailed(false);
    try {
      const suppress = suppressEnterUnreadRef.current;
      const { rooms: loaded } = await BoardChatAPI.RBoardChatRooms({ params: { boardId: board._id } });
      const next = suppress ? loaded.map((r) => ({ ...r, unreadCount: 0 })) : loaded;
      if (suppress) suppressEnterUnreadRef.current = false;
      setRooms(next);
      setSelectedRoomId((prev) => {
        if (prev && next.some((r) => r._id === prev)) return prev;
        if (initialRoomId && next.some((r) => r._id === initialRoomId)) return initialRoomId;
        const last = lastBoardChatRoom(board._id); if (last && next.some((r) => r._id === last)) return last; // 보던 방으로(#2584)
        const general = next.find((r) => r.isGeneral);
        return general?._id || next[0]?._id || null;
      });
    } catch {
      setRoomsFailed(true); // 알림은 useAPIv2가 띄운다. 「불러오는 중」에 머물지 않게(#2734)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useAPIv2 refs are unstable
  }, [board._id]);

  // Web Push / 상단바 → ?boardChatRoom= 딥링크
  // setSearchParams는 hash를 지움. 쿼리만 지울 때도 hash는 반드시 #채팅으로 유지.
  useEffect(() => {
    const targetRoomId = searchParams.get("boardChatRoom");
    if (!targetRoomId || rooms.length === 0) return;
    if (deepLinkHandledRef.current === targetRoomId) return;

    const exists = rooms.some((r) => r._id === targetRoomId);
    deepLinkHandledRef.current = targetRoomId;

    if (exists) {
      setSelectedRoomId(targetRoomId);
      setChatMode("group");
      setDmRoomId(null);
      setDmPartner(null);
    }

    const next = new URLSearchParams(searchParams);
    next.delete("boardChatRoom");
    const search = next.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : "",
        // 딥링크는 채팅 탭 전용 — 해시 유실 시 Tab이 계획서/활동으로 가는 것 방지
        hash: courseBoardTabName(BOARD_TAB.chat),
      },
      { replace: true }
    );
  }, [searchParams, rooms, navigate, location.pathname]);

  useEffect(() => {
    if (!currentUser) return;

    const newSocket = io(
      process.env.REACT_APP_SERVER_URL || window.location.origin,
      { path: "/io/chat", withCredentials: true }
    );

    newSocket.on("connect", () => {
      newSocket.emit("join", {
        academyId: currentUser.academyId,
        userId: currentUser.userId,
      });
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [currentUser?.academyId, currentUser?.userId]);

  useEffect(() => {
    if (!board._id) return;
    BoardAPI.RBoardMemberList({
      params: { _id: board._id },
      query: currentSeason?._id ? { season: currentSeason._id } : undefined,
    })
      .then(({ users }) => setMembers(users))
      .catch(() => {});
  }, [board._id, currentSeason?._id]);

  // 채팅 탭에 들어올 때마다 사이드바 stale unread 제거 후 목록 로드
  useEffect(() => {
    suppressEnterUnreadRef.current = true;
    clearLocalUnreads();
    loadRooms();
  }, [loadRooms, clearLocalUnreads]);

  useEffect(() => {
    if (!socket) return;
    const handleNewMessage = (data: { boardId?: string; room?: string }) => {
      if (data.boardId !== board._id) return;
      if (chatMode === "group" && data.room === selectedRoomId) return;
      loadRooms();
    };
    socket.on("new_message", handleNewMessage);
    return () => {
      socket.off("new_message", handleNewMessage);
    };
  }, [socket, board._id, chatMode, selectedRoomId, loadRooms]);

  const closeNav = useCallback(() => setNavOpen(false), []);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNavOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navOpen]);

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setChatMode("group");
    setDmRoomId(null);
    setDmPartner(null);
    setNavOpen(false);
    setRooms((prev) =>
      prev.map((r) => (r._id === roomId ? { ...r, unreadCount: 0 } : r))
    );
  };

  const handleDMClick = (member: TMemberUser) => {
    if (member.user === currentUser?._id) return;
    setDmRoomId(null);
    setDmPartner(member);
    setChatMode("dm");
    setNavOpen(false);
  };

  const handleDMBack = () => {
    setChatMode("group");
    setDmRoomId(null);
    setDmPartner(null);
  };

  // 상단바 메시지 창에서 같은 보드의 다른 방을 고르면 그 방으로 옮긴다
  useEffect(() => {
    if (initialRoomId && rooms.some((r) => r._id === initialRoomId)) {
      handleSelectRoom(initialRoomId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 방을 고를 때만
  }, [initialRoomId]);

  const openCreateModal = () => {
    setNavOpen(false);
    setShowCreateModal(true);
  };

  const handleRoomCreated = (room: TChatRoom) => {
    setRooms((prev) => {
      const without = prev.filter((r) => r._id !== room._id);
      return [...without, room].sort((a, b) => {
        if (a.isGeneral && !b.isGeneral) return -1;
        if (!a.isGeneral && b.isGeneral) return 1;
        return (a.name || "").localeCompare(b.name || "", "ko");
      });
    });
    setSelectedRoomId(room._id);
    setChatMode("group");
    setShowCreateModal(false);
  };

  // 보드 화면의 채팅 탭: 상단바 메시지 창을 화면 전체로 열어 이 방을 보여 준다
  const fullscreenButton = inPanel ? null : (
    <button
      type="button"
      className={style.fullscreen_btn}
      onClick={() =>
        openChatPanel({ boardId: board._id, boardRoomId: selectedRoomId || undefined, fullscreen: true })
      }
      aria-label={t("chat.fullScreen")}
      title={t("chat.fullScreen")}
    >
      <FullscreenIcon />
    </button>
  );

  const handleRoomUpdated = (room: TChatRoom) => {
    setRooms((prev) => prev.map((r) => (r._id === room._id ? room : r)));
  };

  useRememberedBoardChatRoom(board._id, selectedRoomId);
  const selectedRoom = rooms.find((r) => r._id === selectedRoomId) || null;
  const inviteCandidates = members.filter(
    (m) => m.user !== currentUser?._id
  );

  const sidebarProps = {
    members,
    board,
    rooms,
    selectedRoomId,
    chatMode,
    selectedDMUserId: dmPartner?.user,
    canManageRooms,
    onSelectRoom: handleSelectRoom,
    onCreateRoom: openCreateModal,
    onDMClick: handleDMClick,
  };
  const openNav = docked ? undefined : () => setNavOpen(true);

  return (
    <div
      ref={containerRef}
      className={`${style.container} ${docked ? style.container_docked : ""}`}
    >
      {docked && <BoardChatDockedSidebar {...sidebarProps} />}
      <div className={style.chat_area}>
        {chatMode === "dm" && dmPartner ? (
          <BoardDMPanel
            roomId={dmRoomId}
            partner={dmPartner}
            partnerName={dmPartner.userName}
            socket={socket}
            onBack={handleDMBack}
            onOpenNav={openNav}
            onRoomCreated={(roomId) => setDmRoomId(roomId)}
          />
        ) : selectedRoomId && selectedRoom ? (
          <BoardChatTab
            board={board}
            roomId={selectedRoomId}
            roomName={selectedRoom.isGeneral ? t("chat.general") : selectedRoom.name || t("chat.teamRoom")}
            isGeneral={!!selectedRoom.isGeneral}
            room={selectedRoom}
            boardMembers={members}
            canManageMembers={canManageRooms}
            socket={socket}
            onOpenNav={openNav}
            headerActions={<>{headerActions}{fullscreenButton}</>}
            onNewMessage={onNewMessage}
            onRoomUpdated={handleRoomUpdated}
            onRoomRead={() =>
              setRooms((prev) =>
                prev.map((r) =>
                  r._id === selectedRoomId ? { ...r, unreadCount: 0 } : r
                )
              )
            }
            onLeftRoom={() => {
              const leavingId = selectedRoomId;
              setRooms((prev) => {
                const next = prev.filter((r) => r._id !== leavingId);
                const general = next.find((r) => r.isGeneral);
                setSelectedRoomId(general?._id || null);
                return next;
              });
            }}
          />
        ) : (
          <div className={style.chat_placeholder}>{roomsFailed ? t("chat.noAccess") : t("chat.roomLoading")}</div>
        )}
      </div>

      {navOpen && (
        <div
          className={style.nav_backdrop}
          onClick={closeNav}
          role="presentation"
        >
          <BoardChatMemberSidebar {...sidebarProps} onClose={closeNav} />
        </div>
      )}

      {showCreateModal && (
        <BoardTeamRoomCreateModal
          board={board}
          candidates={inviteCandidates}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleRoomCreated}
        />
      )}
    </div>
  );
};

export default BoardChatContainer;
