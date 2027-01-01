import i18n from "i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Socket, io } from "socket.io-client";
import style from "./navbar.module.scss";

import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TChatRoom } from "types/chat";
import NavbarIconButton from "./NavbarIconButton";
import ChatWindow, { TChatWindowCloseOptions } from "./ChatWindow";
import { updateChatAppBadge } from "utils/appBadge";
import { playNotificationSound } from "utils/notificationSound";
import { subscribeChatRoomsReload } from "utils/chatRoomsReload";
import { isChatRoomOpen } from "utils/activeChatRoom";
import { subscribeOpenChatPanel, TDirectPartner, TOpenChatPanel } from "utils/chatPanelEvents";
import { directPartnerOf, directUnreadByUser, publishDirectChats } from "utils/directChats";
import { directRoomStub, findDirectRoom } from "./chatWindow/directRoom";
import { closeReadChatTray } from "utils/pushTray";
import { useResumeRefresh } from "utils/resumeRefresh";
import { useSocketReconnect } from "./chatUi/useSocketReconnect";
import useMediaQuery from "hooks/useMediaQuery";
import useNavbarPanel, { useNavbarPanelOpen } from "./useNavbarPanel";
import { boardBadgeTotal, isQuietNewMessage } from "pages/boards/altBoard/boardChatWorkspace";

/** 목록에 아직 없는 보드 채팅방 (보드 화면이 알려 준 id만으로 연다) */
const boardRoomStub = (roomId: string, boardId: string): TChatRoom => {
  const now = new Date().toISOString();
  return {
    _id: roomId,
    type: "board",
    board: boardId,
    participants: [],
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
};

const Chat = () => {
  const { currentUser, currentSchool, currentSeason } = useAuth();
  const { ChatAPI, NotificationAPI } = useAPIv2();
  const [searchParams, setSearchParams] = useSearchParams();

  const [socket, setSocket] = useState<Socket>();
  const [rooms, setRooms] = useState<TChatRoom[]>([]);
  const [boardRooms, setBoardRooms] = useState<TChatRoom[]>([]);
  const [archivedRooms, setArchivedRooms] = useState<TChatRoom[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [selectedRoom, setSelectedRoom] = useState<TChatRoom | null>(null);
  /** 메시지 창 안에서 보고 있는 보드 채팅방 */
  const [selectedBoardRoom, setSelectedBoardRoom] = useState<TChatRoom | null>(
    null
  );
  /**
   * fullscreen: 보드 채팅 탭의 전체 화면 버튼으로 열 때 창을 새로 띄워 전체 화면으로 시작
   * beside: 보드에서 이름을 눌러 열 때 창 바깥(보드)을 계속 누를 수 있게 한다
   */
  const [panelOpen, setPanelOpen] = useState({ key: 0, fullscreen: false, beside: false });
  const [chatWindowActive, setChatWindowActive] = useState(false);
  const [chatEnabled, setChatEnabled] = useState<boolean | null>(null);

  const chatDivRef = useRef<HTMLDivElement>(null);
  const soundEnabledRef = useRef(true);
  const chatWindowActiveRef = useRef(false);
  const chatRoomDeepLinkHandledRef = useRef<string | null>(null);
  const boardRoomsRef = useRef<TChatRoom[]>([]);
  /** 이름을 잇달아 누르면 마지막에 누른 사람만 연다 */
  const openDirectSeqRef = useRef(0);
  /** 늦게 도착한 loadRooms 응답이 최신 합산을 덮지 못하게 */
  const loadRoomsEpochRef = useRef(0);

  // Keep refs in sync with state
  chatWindowActiveRef.current = chatWindowActive;
  boardRoomsRef.current = boardRooms;

  const applyUnreadTotal = (dmRooms: TChatRoom[], board: TChatRoom[]) => {
    const count =
      dmRooms.reduce((sum, room) => sum + (room.unreadCount ?? 0), 0) +
      boardBadgeTotal(board);
    setUnreadCount(count);
    updateChatAppBadge(count);
  };

  // Load sound preference
  useEffect(() => {
    if (currentUser?._id) {
      NotificationAPI.RNotificationSettings()
        .then(({ settings }) => {
          soundEnabledRef.current = settings.soundEnabled ?? true;
        })
        .catch(() => {});
    }
  }, [currentUser?._id]);

  const loadRooms = async () => {
    if (!currentUser?._id) return;
    const epoch = ++loadRoomsEpochRef.current;
    try {
      // DM 먼저 반영 — 보드방 API 지연/실패가 채팅 아이콘을 막지 않게
      const { rooms: dmRooms } = await ChatAPI.RChatRooms();
      if (epoch !== loadRoomsEpochRef.current) return;
      setRooms(dmRooms);
      setChatEnabled(true);
      applyUnreadTotal(dmRooms, boardRoomsRef.current);

      const boardQuery: { season?: string; school?: string } = {};
      if (currentSeason?._id) boardQuery.season = currentSeason._id;
      if (currentSchool?._id) boardQuery.school = currentSchool._id;

      const { rooms: board } = await ChatAPI.RChatBoardRooms({
        query: boardQuery,
      }).catch(() => ({ rooms: [] as TChatRoom[] }));
      if (epoch !== loadRoomsEpochRef.current) return;
      setBoardRooms(board);
      applyUnreadTotal(dmRooms, board);

      const { rooms: archived } = await ChatAPI.RChatRooms({
        query: { archived: "true" },
      });
      if (epoch !== loadRoomsEpochRef.current) return;
      setArchivedRooms(archived);
      // 앱에서 다 읽은 방의 잠금화면 알림을 닫아 휴대폰 아이콘 뱃지도 지운다
      void closeReadChatTray([...dmRooms, ...board, ...archived]);
    } catch (err: any) {
      if (epoch !== loadRoomsEpochRef.current) return;
      // Chat may not be enabled
      if (err?.response?.data?.message === "CHAT_NOT_ENABLED") {
        setChatEnabled(false);
        updateChatAppBadge(0);
      }
    }
  };

  // Socket setup
  useEffect(() => {
    if (!currentUser?._id) return;

    const newSocket = io(`${process.env.REACT_APP_SERVER_URL}`, {
      path: "/io/chat",
      withCredentials: true,
    });

    newSocket.on("connect", () => {
      newSocket.emit("join", {
        academyId: currentUser.academyId,
        userId: currentUser.userId,
      });
    });

    newSocket.on("new_message", (data?: { room?: string; muted?: boolean; message?: { content: string } }) => {
      // 지금 열어 둔 방이면 그 화면이 읽음 처리 후 목록을 다시 부른다.
      // 여기서 먼저 부르면 읽기 전 값으로 뱃지가 다시 올라간다.
      if (isChatRoomOpen(data?.room)) return;
      loadRooms();
      // 알림을 끈 보드 채팅방은 나를 멘션할 때만 소리를 낸다
      if (
        !isQuietNewMessage(data || {}, currentUser?.userName) &&
        soundEnabledRef.current &&
        !chatWindowActiveRef.current
      ) {
        void playNotificationSound();
      }
    });

    newSocket.on("participants_added", () => {
      loadRooms();
    });

    // 지우거나 고친 글이 마지막 글이면 미리보기가 바뀐다(#2704)
    newSocket.on("message_deleted", () => {
      loadRooms();
    });
    newSocket.on("message_edited", () => {
      loadRooms();
    });

    newSocket.on("participant_removed", () => {
      loadRooms();
    });

    // 다른 기기(휴대폰·PC)에서 읽었을 때도 뱃지를 지운다
    newSocket.on("room_read_self", () => {
      loadRooms();
    });

    setSocket(newSocket);

    return () => {
      newSocket.close();
    };
  }, [currentUser?._id]);

  useEffect(() => {
    if (currentUser?._id) {
      loadRooms();
    }
  }, [currentUser?._id, currentSeason?._id, currentSchool?._id]);

  // 보드 채팅 읽음 완료 후 목록만 재조회 (소켓/사운드 경로는 그대로)
  useEffect(() => {
    return subscribeChatRoomsReload(() => {
      void loadRooms();
    });
  }, [currentUser?._id, currentSeason?._id, currentSchool?._id]);

  // 끊겼다 다시 붙거나 앱으로 돌아오면 놓친 메시지·읽음을 서버 값으로 맞춘다
  const loadRoomsRef = useRef(loadRooms);
  loadRoomsRef.current = loadRooms;
  useSocketReconnect(socket, () => void loadRoomsRef.current());
  useResumeRefresh(() => void loadRoomsRef.current());

  // 보드 채팅 탭의 전체 화면 버튼 → 메시지 창에서 그 방을 크게 연다
  const openBoardRoomInPanel = (detail: TOpenChatPanel) => {
    const list = boardRoomsRef.current;
    const target =
      list.find((r) => r._id === detail.boardRoomId) ||
      (detail.boardId
        ? list.find((r) => r.board === detail.boardId && r.isGeneral) ||
          list.find((r) => r.board === detail.boardId)
        : undefined) ||
      (detail.boardRoomId && detail.boardId
        ? boardRoomStub(detail.boardRoomId, detail.boardId)
        : null);
    if (!target) return;
    setSelectedRoom(null);
    setSelectedBoardRoom(target);
    setPanelOpen((prev) => ({
      key: prev.key + 1,
      fullscreen: !!detail.fullscreen,
      beside: false,
    }));
    setChatWindowActive(true);
  };

  // 보드의 멤버 이름 → 메시지 창에서 그 사람과의 1:1을 연다.
  // 목록에 없으면 서버에 한 번 더 묻고(늦게 받은 목록 때문에 있던 대화가 빈 화면으로 보이지 않게), 그래도 없으면 빈 대화로 연다.
  const openDirectInPanel = async (partner: TDirectPartner) => {
    if (!currentUser) return;
    const seq = ++openDirectSeqRef.current;
    let target = findDirectRoom([...rooms, ...archivedRooms], partner.user, currentUser._id);
    if (!target) {
      try {
        const [open, archived] = await Promise.all([
          ChatAPI.RChatRooms(),
          ChatAPI.RChatRooms({ query: { archived: "true" } }),
        ]);
        target = findDirectRoom([...open.rooms, ...archived.rooms], partner.user, currentUser._id);
      } catch (err) {
        ALERT_ERROR(err);
        return;
      }
      if (seq !== openDirectSeqRef.current) return;
    }
    const { _id: user, userId, userName, profile } = currentUser;
    setSelectedBoardRoom(null);
    setSelectedRoom(target ?? directRoomStub({ user, userId, userName, profile }, partner));
    if (!chatWindowActiveRef.current) {
      setPanelOpen((prev) => ({ ...prev, fullscreen: false, beside: true }));
      setChatWindowActive(true);
    }
  };

  const openPanelRef = useRef<(detail: TOpenChatPanel) => void>(() => {});
  openPanelRef.current = (detail) =>
    detail.directUser ? void openDirectInPanel(detail.directUser) : openBoardRoomInPanel(detail);
  useEffect(() => subscribeOpenChatPanel((detail) => openPanelRef.current(detail)), []);

  // 보드 채팅의 멤버 목록이 볼 1:1 안 읽은 수와 지금 열린 상대
  const directUnread = useMemo(() => directUnreadByUser(rooms, currentUser?._id), [rooms, currentUser?._id]);
  const openUser = (chatWindowActive && directPartnerOf(selectedRoom, currentUser?._id)?.user) || null;
  useEffect(() => publishDirectChats({ unread: directUnread, openUser }), [directUnread, openUser]);
  useEffect(() => () => publishDirectChats(), []);

  // Web Push 클릭 → ?chatRoom= 딥링크
  useEffect(() => {
    const chatRoomId = searchParams.get("chatRoom");
    if (!chatRoomId || chatEnabled === false) return;
    if (chatRoomDeepLinkHandledRef.current === chatRoomId) return;
    if (rooms.length === 0 && archivedRooms.length === 0) return;

    const target =
      rooms.find((r) => r._id === chatRoomId) ||
      archivedRooms.find((r) => r._id === chatRoomId);

    chatRoomDeepLinkHandledRef.current = chatRoomId;
    const next = new URLSearchParams(searchParams);
    next.delete("chatRoom");
    setSearchParams(next, { replace: true });

    if (target) {
      setSelectedRoom(target);
      setSelectedBoardRoom(null);
      setChatWindowActive(true);
    }
  }, [searchParams, rooms, archivedRooms, chatEnabled]);

  const handleRoomSelect = (room: TChatRoom | null): void => {
    setSelectedRoom(room);
  };

  const handleNewChatCreated = (room: TChatRoom) => {
    setSelectedRoom(room);
    loadRooms();
  };

  const closePanel = (options?: TChatWindowCloseOptions) => {
    setChatWindowActive(false);
    if (!options?.skipReload) loadRooms();
  };
  // 크게 연 메시지는 보고 있는 방을 Alter에게 물을 수 있게 그 옆에 남는다. 두 창이 나란히 설 너비가 없으면 하나만 연다.
  const chatIsWideRef = useRef(false);
  const alterOpen = useNavbarPanelOpen("alter");
  const fitsBoth = useMediaQuery("(min-width: 1100px)");
  useNavbarPanel("chat", chatWindowActive, (opener) => {
    if (opener !== "alter" || !chatIsWideRef.current || !fitsBoth) closePanel();
  });
  useEffect(() => {
    if (!fitsBoth && alterOpen && chatWindowActive) closePanel();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 나란히 둔 채 브라우저 창을 좁혔을 때만
  }, [fitsBoth]);

  const handleChatIconClick = () => {
    openDirectSeqRef.current += 1;
    setPanelOpen((prev) => ({ ...prev, fullscreen: false, beside: false }));
    setChatWindowActive((prev) => !prev);
  };

  // 학부모는 보드 채팅만 쓴다(일반 채팅 API는 학부모에게 닫혀 있다)
  if (currentUser?.isParent) {
    return null;
  }

  // Don't render if chat is not enabled at school or academy level
  if (
    currentSchool?.chatEnabled === false ||
    currentSchool?.academyFeatures?.chatEnabled === false
  ) {
    return null;
  }

  // Don't render if chat is not enabled or still checking
  if (chatEnabled === false || chatEnabled === null) {
    return null;
  }

  return (
    <div className={style.notification} ref={chatDivRef}>
      <NavbarIconButton
        icon="chat"
        label={i18n.t("common:msgr.title")}
        count={unreadCount}
        open={chatWindowActive}
        onClick={handleChatIconClick}
      />

      {chatWindowActive && (
        <ChatWindow
          key={panelOpen.key}
          initialFullscreen={panelOpen.fullscreen}
          beside={panelOpen.beside}
          besideAlter={alterOpen}
          boardRoom={selectedBoardRoom}
          onBoardRoomSelect={setSelectedBoardRoom}
          room={selectedRoom}
          rooms={rooms}
          boardRooms={boardRooms}
          archivedRooms={archivedRooms}
          socket={socket}
          isWideRef={chatIsWideRef}
          onClose={closePanel}
          onRoomSelect={handleRoomSelect}
          onRoomUpdated={(updatedRoom) => {
            // 목록에서 다른 방을 고정해도 보고 있던 방은 그대로 둔다
            setSelectedRoom((prev) => (prev?._id === updatedRoom._id ? updatedRoom : prev));
            loadRooms();
          }}
          onNewChatCreated={handleNewChatCreated}
          onRoomLeft={() => {
            setSelectedRoom(null);
            loadRooms();
          }}
        />
      )}
    </div>
  );
};

export default Chat;
