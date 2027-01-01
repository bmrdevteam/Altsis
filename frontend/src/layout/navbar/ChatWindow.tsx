import i18n from "i18n";
import { BOARD_TAB, boardTabNameAt } from "utils/boardTabs";
import { MutableRefObject, useCallback, useEffect, useRef, useState } from "react";
import useEscapeLayer from "components/popup/useEscapeLayer";
import { Socket } from "socket.io-client";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TChatRoom, TChatMessage } from "types/chat";
import Svg from "assets/svg/Svg";
import NewChat from "./NewChat";
import ChatFileStorage from "./ChatFileStorage";
import ChatRoomListPanel from "./chatWindow/ChatRoomListPanel";
import ChatRoomMenu from "./chatWindow/ChatRoomMenu";
import BoardChatInline from "./chatWindow/BoardChatInline";
import RoomConversation from "./chatWindow/RoomConversation";
import { findDirectRoom, roomDraftKey } from "./chatWindow/directRoom";
import { useChatRoomActions } from "./chatWindow/useChatRoomActions";
import { useChatSplitLayout } from "./chatWindow/useChatSplitLayout";
import { SidebarIcon } from "./chatUi/PanelIcons";
import { useSocketReconnect } from "./chatUi/useSocketReconnect";
import { useDirectChatEdit } from "./chatUi/useDirectChatEdit";
import { mergeMessages } from "pages/boards/altBoard/boardChatFormat";
import { firstUnreadMessageId } from "pages/boards/altBoard/boardChatWorkspace";
import { useBoardChatDraft } from "pages/boards/altBoard/useBoardChatDraft";
import { useBoardChatFileAttach } from "pages/boards/altBoard/useBoardChatFileAttach";
import { markChatRoomOpen } from "utils/activeChatRoom";
import { rememberBoardChatDraft } from "utils/boardChatMemory";
import { requestChatRoomsReload } from "utils/chatRoomsReload";
import { directPartnerOf } from "utils/directChats";
import { useResumeRefresh } from "utils/resumeRefresh";
import {
  ChatPanelShell,
  ChatPanelHeader,
  ChatEmptyState,
  chatUiStyle,
} from "./chatUi";
import {
  formatQuotePrefix,
} from "./chatUi/chatMessageExtras";
import {
  patchParticipantsReadAt,
  useChatExtrasSocket,
  useChatReactionToggle,
} from "./chatUi/useChatExtras";
import style from "./chat.module.scss";
import { avatarFallback, profileSrc } from "utils/avatarFallback";

const PAGE_SIZE = 50;

/** 보낼 수 있는 크기인지. 너무 크면 알린다 */
const fitsFileLimit = (file: File) => {
  const max = file.type.startsWith("image/") ? 10 : 20;
  if (file.size <= max * 1024 * 1024) return true;
  alert(i18n.t("common:msgr.fileTooLarge", { max: `${max}MB` }));
  return false;
};

export type TChatWindowCloseOptions = {
  /** 보드 채팅으로 이동할 때: 읽음 전 loadRooms가 뱃지를 다시 올리지 않게 */
  skipReload?: boolean;
};

type Props = {
  room: TChatRoom | null;
  /** 창 안에 띄운 보드 채팅방 */
  boardRoom?: TChatRoom | null;
  onBoardRoomSelect: (room: TChatRoom | null) => void;
  /** 처음부터 화면 전체로 연다(보드 채팅 탭의 전체 화면 버튼) */
  initialFullscreen?: boolean;
  /** 보드 옆에 띄운 창: 바깥을 눌러도 닫히지 않아 보드를 계속 쓴다 */
  beside?: boolean;
  /** 지금 목록과 대화를 나란히 둔 큰 창인가(창 밖에서 읽는다) */
  isWideRef?: MutableRefObject<boolean>;
  /** Alter가 오른쪽에 함께 열려 있다. 그 왼쪽에 선다 */
  besideAlter?: boolean;
  rooms: TChatRoom[];
  boardRooms?: TChatRoom[];
  archivedRooms?: TChatRoom[];
  socket?: Socket;
  onClose: (options?: TChatWindowCloseOptions) => void;
  onRoomSelect: (room: TChatRoom | null) => void;
  onRoomUpdated?: (room: TChatRoom) => void;
  onNewChatCreated: (room: TChatRoom) => void;
  onRoomLeft: () => void;
};

const ChatWindow = ({ room: initialRoom, boardRoom = null, onBoardRoomSelect, initialFullscreen, beside, besideAlter, isWideRef, rooms, boardRooms = [], archivedRooms = [], socket, onClose, onRoomSelect, onRoomUpdated, onNewChatCreated, onRoomLeft }: Props) => {
  const { currentUser } = useAuth();
  // 새 디자인 스타일: 크게 보면 목록과 대화를 나란히 둔다
  const compact = useTheme().designStyle === "modern";
  const { ChatAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const [room, setRoom] = useState<TChatRoom | null>(initialRoom);
  const [messages, setMessages] = useState<TChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isTyping, setIsTyping] = useState<{
    userId: string;
    userName: string;
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  /** 방을 열 때 안 읽은 첫 메시지 */
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [showChatList, setShowChatList] = useState(!initialRoom && !boardRoom);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showStorage, setShowStorage] = useState(false);
  const [isExpanded, setIsExpanded] = useState(!!initialFullscreen);
  const [isFullscreen, setIsFullscreen] = useState(!!initialFullscreen);
  const { listCollapsed, toggleListCollapsed, narrow } = useChatSplitLayout();
  const [inputFocusNonce, setInputFocusNonce] = useState(0);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const edit = useDirectChatEdit(room?._id, newMessage, setNewMessage, setMessages, () =>
    setInputFocusNonce((n) => n + 1)
  );

  const partner = directPartnerOf(room, currentUser?._id);
  /** 답을 기다리는 사이 다른 방으로 옮겼는지 본다(늦게 온 답이 옮긴 방에 섞이지 않게) */
  const roomRef = useRef(room);
  roomRef.current = room;

  // 방마다 쓰던 글을 따로 둔다: 다른 사람에게 쓰던 글이나 고른 파일이 옮긴 방에 남지 않게
  const draftKey = roomDraftKey(room, currentUser?._id);
  const draft = useBoardChatDraft(draftKey, newMessage, !!edit.editing);
  useEffect(() => {
    setNewMessage(draft.restore());
    setIsTyping(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 방을 옮길 때만
  }, [draftKey]);

  // Update room when initialRoom changes
  useEffect(() => {
    setRoom(initialRoom);
    setShowChatList(!initialRoom && !boardRoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 1:1 방이 바뀔 때만
  }, [initialRoom]);

  // 빈 대화를 열어 둔 사이 상대가 먼저 말을 걸면 그 방으로 잇는다
  useEffect(() => {
    if (!room || room._id || !partner) return;
    const made = findDirectRoom(rooms, partner.user, currentUser?._id);
    if (made) onRoomSelect(made);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 목록이 바뀔 때만
  }, [rooms]);

  // 열린 방: 상단바가 읽음 전에 뱃지를 다시 올리지 않게
  const openRoomId = room && !showChatList ? room._id : null;
  useEffect(() => (openRoomId ? markChatRoomOpen(openRoomId) : undefined), [openRoomId]);

  // 다시 연결되거나 화면으로 돌아오면 방에 다시 들어가 놓친 메시지를 받는다
  const catchUpRef = useRef(() => {});
  catchUpRef.current = () => {
    if (!room?._id) return;
    socket?.emit("join_room", { roomId: room._id });
    loadMessages(true);
  };
  useSocketReconnect(socket, () => catchUpRef.current());
  useResumeRefresh(() => catchUpRef.current());

  /** 최근 메시지를 부르고 읽음 처리한다. catchUp이면 불러 둔 이전 메시지에 합친다. */
  const loadMessages = async (catchUp = false) => {
    if (!room) return;
    const roomId = room._id;
    // 창을 열어 둔 채 받은 방보다 상단바 목록의 읽은 때가 새것이다
    const listed = [...rooms, ...archivedRooms].find((r) => r._id === roomId) ?? room;
    const lastReadAt = listed.participants.find((p) => p.user === currentUser?._id)?.lastReadAt;
    try {
      const { messages: latest } = await ChatAPI.RChatMessages({ params: { roomId }, query: { limit: PAGE_SIZE } });
      if (roomRef.current?._id !== roomId) return;
      if (catchUp) setMessages((prev) => mergeMessages(prev, latest));
      else {
        setMessages(latest);
        setFirstUnreadId(firstUnreadMessageId(latest, currentUser?._id, lastReadAt));
        setHasMore(latest.length >= PAGE_SIZE);
      }
      setIsLoading(false);

      // 읽음 처리 뒤 상단바 목록·뱃지를 다시 맞춘다
      await ChatAPI.UChatRoomRead({ params: { roomId } });
      requestChatRoomsReload();
    } catch (err) {
      ALERT_ERROR(err);
      setIsLoading(false);
    }
  };

  const loadMore = async () => {
    if (!room?._id || !messages.length) return;
    const roomId = room._id;
    try {
      const { messages: older } = await ChatAPI.RChatMessages({
        params: { roomId },
        query: { limit: PAGE_SIZE, before: messages[0].createdAt },
      });
      if (roomRef.current?._id !== roomId) return;
      setHasMore(older.length >= PAGE_SIZE);
      setMessages((prev) => mergeMessages(prev, older));
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (!room) return;
    setMessages([]);
    setFirstUnreadId(null);
    setHasMore(false);
    setIsLoading(!!room._id);
    if (room._id) loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 방을 옮길 때만
  }, [room?._id, draftKey]);

  // Socket events
  useEffect(() => {
    if (!socket || !room?._id) return;

    socket.emit("join_room", { roomId: room._id });

    const handleNewMessage = (data: {
      room: string;
      message: TChatMessage;
    }) => {
      if (data.room === room._id) {
        setMessages((prev) => [...prev, data.message]);
        // 화면이 꺼져 있으면 읽지 않은 채로 둔다(돌아오면 catchUp이 읽음 처리)
        if (document.visibilityState !== "visible") return;
        ChatAPI.UChatRoomRead({ params: { roomId: room._id } })
          .then(() => requestChatRoomsReload())
          .catch(() => {});
      }
    };

    const handleUserTyping = (data: {
      roomId: string;
      userId: string;
      userName: string;
      isTyping: boolean;
    }) => {
      if (data.roomId === room._id && data.userId !== currentUser?.userId) {
        if (data.isTyping) {
          setIsTyping({ userId: data.userId, userName: data.userName });
        } else {
          setIsTyping(null);
        }
      }
    };

    const handleMessageDeleted = (data: {
      room: string;
      messageId: string;
    }) => {
      if (data.room === room._id) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === data.messageId ? { ...m, isDeleted: true } : m
          )
        );
      }
    };

    socket.on("new_message", handleNewMessage);
    socket.on("user_typing", handleUserTyping);
    socket.on("message_deleted", handleMessageDeleted);

    return () => {
      socket.emit("leave_room", { roomId: room._id });
      socket.off("new_message", handleNewMessage);
      socket.off("user_typing", handleUserTyping);
      socket.off("message_deleted", handleMessageDeleted);
    };
  }, [socket, room?._id, currentUser?.userId]);

  useChatExtrasSocket({
    socket,
    roomId: room?._id,
    setMessages,
    onRoomRead: (userId, lastReadAt) => {
      patchParticipantsReadAt(setRoom, userId, lastReadAt);
    },
  });

  const requestToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!room) return {};
      return ChatAPI.UChatMessageReaction({
        params: { roomId: room._id, messageId },
        data: { emoji },
      });
    },
    [ChatAPI, room]
  );

  const handleToggleReaction = useChatReactionToggle({
    currentUser: currentUser
      ? {
          _id: currentUser._id,
          userId: currentUser.userId,
          userName: currentUser.userName,
        }
      : undefined,
    setMessages,
    requestToggle: requestToggleReaction,
  });

  const handleReply = (message: TChatMessage) => {
    if (edit.editing) edit.cancel(); // 답장이 고치던 메시지를 바꾸지 않게(#2585)
    const prefix = formatQuotePrefix(
      message.senderName,
      message,
      message.createdAt
    );
    setNewMessage((prev) => (prev.startsWith(prefix) ? prev : prefix + prev));
    setInputFocusNonce((n) => n + 1);
  };

  const movedFrom = (key: string) => roomDraftKey(roomRef.current, currentUser?._id) !== key;

  /** 메시지를 보낼 방. 아직 말을 나눈 적 없는 사람이면 이때 방을 만든다(이미 있으면 서버가 그 방을 준다). */
  const roomToSend = async (from: TChatRoom) => {
    if (from._id || !partner) return from;
    const { user, userId, userName, profile } = partner;
    const { room: made } = await ChatAPI.CChatRoom({
      data: { type: "direct", participants: [{ user, userId, userName, profile }] },
    });
    return made;
  };

  /** 보낸 메시지를 화면에 넣는다. 방금 만든 방이면 그 방을 열어 서버 값으로 다시 부른다. */
  const showSent = (to: TChatRoom, message: TChatMessage) => {
    if (movedFrom(draftKey)) return;
    if (roomRef.current?._id !== to._id) {
      onRoomSelect(to);
      return;
    }
    setMessages((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
  };

  const sendFile = async (file: File) => {
    if (!room) return;
    try {
      const formData = new FormData();
      formData.append("file", file);
      const to = await roomToSend(room);
      const params = { roomId: to._id };
      const { attachment } = await ChatAPI.CChatFileUpload({ params, data: formData });
      const messageType = file.type.startsWith("image/") ? "image" : "file";
      const { message } = await ChatAPI.CChatMessage({ params, data: { content: file.name, messageType, attachment } });
      showSent(to, message);
    } catch (err) {
      ALERT_ERROR(err);
      throw err;
    }
  };
  const attach = useBoardChatFileAttach({ roomId: draftKey, send: sendFile, accept: fitsFileLimit });

  const busy = isSending || attach.isUploading || edit.isSaving;
  const handleSend = async () => {
    if (busy) return;
    if (attach.pendingFile) {
      await attach.upload();
      return;
    }
    if (edit.editing) {
      await edit.submit();
      return;
    }
    if (!room || !newMessage.trim()) return;

    // 보내는 동안 입력 칸은 열어 두고(이어 칠 수 있게) 보낼 글은 먼저 비운다. 실패하면 되돌린다(#2705, 보드 채팅 #2588과 같게).
    const text = newMessage;
    setNewMessage("");
    setIsSending(true);
    try {
      const to = await roomToSend(room);
      const { message } = await ChatAPI.CChatMessage({ params: { roomId: to._id }, data: { content: text } });
      showSent(to, message);
    } catch (err) {
      if (movedFrom(draftKey)) rememberBoardChatDraft(draftKey, text);
      else setNewMessage((now) => (now.trim() ? now : text));
      ALERT_ERROR(err);
    }
    setIsSending(false);
  };

  const handleTyping = () => {
    if (socket && room?._id) {
      socket.emit("typing", {
        roomId: room._id,
        userId: currentUser?.userId,
        userName: currentUser?.userName,
        isTyping: true,
      });

      // Clear previous timeout
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }

      // Set timeout to stop typing indicator
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit("typing", {
          roomId: room._id,
          userId: currentUser?.userId,
          userName: currentUser?.userName,
          isTyping: false,
        });
      }, 2000);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    if (!room) return;
    try {
      await ChatAPI.DChatMessage({
        params: { roomId: room._id, messageId },
      });
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId ? { ...m, isDeleted: true } : m
        )
      );
    } catch {}
  };

  const roomActions = useChatRoomActions({
    onUpdated: (updated) => {
      if (room?._id === updated._id) setRoom(updated);
      onRoomUpdated?.(updated);
    },
    onGone: () => {
      setRoom(null);
      setShowChatList(true);
      onRoomLeft();
    },
  });

  const handleRoomClick = (selectedRoom: TChatRoom) => {
    // DM/그룹: 패널 안에서 바로 채팅방 대화로 진입
    setShowNewChat(false);
    setShowStorage(false);
    onBoardRoomSelect(null);
    onRoomSelect(selectedRoom);
    setRoom(selectedRoom);
    setShowChatList(false);
  };

  // 보드 채팅은 이 창 안에 띄운다(보드 화면으로 옮겨 가지 않는다)
  const handleBoardRoomClick = (selectedRoom: TChatRoom) => {
    if (!selectedRoom.board) return;
    setRoom(null);
    onRoomSelect(null);
    onBoardRoomSelect(selectedRoom);
    setShowChatList(false);
  };

  // 보드 화면의 채팅 탭으로 옮겨 간다
  const goToBoardChat = (selectedRoom: TChatRoom) => {
    if (!selectedRoom.board) return;
    // 읽음 전에 loadRooms 하면 옛 unread로 뱃지가 다시 올라감 → 창만 닫고
    // 보드 쪽 읽음 + requestChatRoomsReload에 맡긴다.
    onClose({ skipReload: true });
    const basePath =
      selectedRoom.coursePath || `/boards/${selectedRoom.board}`;
    navigate({
      pathname: basePath,
      search: `?boardChatRoom=${encodeURIComponent(selectedRoom._id)}`,
      hash: boardTabNameAt(basePath, BOARD_TAB.chat),
    });
  };

  const handleListShowStorage = (targetRoom: TChatRoom) => {
    onRoomSelect(targetRoom);
    setRoom(targetRoom);
    setShowChatList(false);
    setShowStorage(true);
  };

  const handleNewChatComplete = (newRoom: TChatRoom) => {
    setShowNewChat(false);
    onNewChatCreated(newRoom);
    setRoom(newRoom);
    setShowChatList(false);
  };

  const getRoomDisplayName = (targetRoom?: TChatRoom | null) => {
    const r = targetRoom ?? room;
    if (r?.type === "direct") {
      const other = r.participants.find(
        (p) => p.user !== currentUser?._id
      );
      return other?.userName || r?.name || i18n.t("common:msgr.chat");
    }
    return r?.name || i18n.t("common:msgr.chat");
  };

  // 모던 + 크게 보기, 또는 전체 화면: 목록과 대화를 나란히 (2단).
  // 좁은 화면(휴대폰)에서는 나란히 두면 대화 칸이 너무 좁아 한 칸씩 보여 준다.
  const hasConversation = !!room || !!boardRoom;
  const split = ((compact && isExpanded) || isFullscreen) && !narrow;
  // 「크게」는 디자인과 상관없이 Alter 창과 나란히 둘 수 있다
  const wide = (isExpanded || isFullscreen) && !narrow;
  useEffect(() => {
    if (!isWideRef) return;
    isWideRef.current = wide;
    return () => {
      isWideRef.current = false;
    };
  }, [isWideRef, wide]);
  const inConversation = split ? hasConversation : !showChatList && hasConversation;
  const showSplitList = split && !listCollapsed;

  // 1:1·보드 채팅 목록
  const chatListContent = (
    <ChatRoomListPanel
      rooms={rooms}
      boardRooms={boardRooms}
      archivedRooms={archivedRooms}
      split={split}
      activeRoomId={room?._id}
      activeBoardRoomId={boardRoom?._id}
      currentUserId={currentUser?.userId ?? ""}
      currentUserObjId={currentUser?._id ?? ""}
      getRoomDisplayName={getRoomDisplayName}
      onRoomClick={handleRoomClick}
      onBoardRoomClick={handleBoardRoomClick}
      onPin={roomActions.pin}
      onShowStorage={handleListShowStorage}
      onArchive={roomActions.archive}
      onLeave={roomActions.leave}
      onNewChat={() => setShowNewChat(true)}
    />
  );

  const chatConversationContent = room ? (
    <RoomConversation
      room={room}
      roomKey={draftKey}
      messages={messages}
      isLoading={isLoading}
      firstUnreadId={firstUnreadId}
      hasMore={hasMore}
      onLoadMore={loadMore}
      typingName={isTyping?.userName}
      input={newMessage}
      onInput={setNewMessage}
      onSend={handleSend}
      onKeyDown={edit.keyDownWhileEditing(handleSend)}
      onTyping={handleTyping}
      busy={busy}
      onCancelEdit={edit.editing ? edit.cancel : undefined}
      attach={attach}
      focusNonce={inputFocusNonce}
      autoFocus={!showStorage && "idle"}
      onReply={handleReply}
      onEdit={edit.start}
      onDelete={handleDeleteMessage}
      onToggleReaction={handleToggleReaction}
    />
  ) : null;

  // 2단: 대화를 고르기 전 오른쪽 칸
  const splitConversation = chatConversationContent ?? (
    <ChatEmptyState
      icon={
        <Svg
          type="chatBubble"
          width="40px"
          height="40px"
          style={{ fill: "var(--accent-4, #ccc)" }}
        />
      }
      title={i18n.t("common:msgr.pickRoom")}
    />
  );

  const boardConversation = boardRoom ? <BoardChatInline boardRoom={boardRoom} /> : null;
  const chatContent = (
    <div className={style.chat_window}>
      {showChatList || !hasConversation ? chatListContent : boardConversation ?? chatConversationContent}
    </div>
  );

  const handleClose = () => {
    setIsExpanded(false);
    setIsFullscreen(false);
    onClose();
  };
  // Esc는 한 번에 하나씩: 전체 화면을 먼저 줄이고, 그다음 창을 닫는다(쓰던 글은 방마다 남는다)
  useEscapeLayer(() => (isFullscreen ? setIsFullscreen(false) : handleClose()));

  const listToggle = (
    <button
      type="button"
      className={chatUiStyle.iconBtn}
      onClick={toggleListCollapsed}
      aria-label={listCollapsed ? i18n.t("common:msgr.expandList") : i18n.t("common:msgr.collapseList")}
      title={listCollapsed ? i18n.t("common:msgr.expandList") : i18n.t("common:msgr.collapseList")}
    >
      <SidebarIcon collapsed={listCollapsed} />
    </button>
  );

  // 대화 머리글: 1:1이면 상대 프로필 사진
  const partnerAvatar = partner ? (
    <img
      className={style.split_header_avatar}
      src={profileSrc(partner.profile, partner.userName, partner.user)}
      alt=""
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = avatarFallback(partner.userName, partner.user);
      }}
    />
  ) : undefined;

  const panelHeader = (
    <ChatPanelHeader
      title={
        inConversation && boardRoom
          ? boardRoom.boardName || boardRoom.name || i18n.t("common:msgr.boardChat")
          : inConversation
          ? getRoomDisplayName()
          : split ? "" : i18n.t("common:msgr.title")
      }
      subtitle={
        inConversation && room && room.type !== "direct"
          ? room.participants.map((p) => p.userName).join(", ")
          : undefined
      }
      leading={
        split ? (
          <>
            {listCollapsed ? listToggle : null}
            {partnerAvatar}
          </>
        ) : !inConversation ? (
          <Svg
            type="chat"
            width="16px"
            height="16px"
            style={{ fill: "var(--accent-1, #333)" }}
          />
        ) : partnerAvatar
      }
      onBack={
        inConversation && !split
          ? () => {
              setShowChatList(true);
              setRoom(null);
              // 목록으로 나간 뒤 창을 닫으면 재오픈 시에도 목록 유지
              onRoomSelect(null);
              onBoardRoomSelect(null);
            }
          : undefined
      }
      actions={
        inConversation && room?._id ? (
          <ChatRoomMenu
            room={room}
            onPin={() => roomActions.pin(room)}
            onShowStorage={() => setShowStorage(true)}
            onArchive={() => roomActions.archive(room)}
            onLeave={() => roomActions.leave(room)}
          />
        ) : inConversation && boardRoom ? (
          <button
            type="button"
            className={chatUiStyle.iconBtn}
            onClick={() => goToBoardChat(boardRoom)}
            aria-label={i18n.t("common:msgr.openInBoard")}
            title={i18n.t("common:msgr.openInBoard")}
          >
            <Svg type="openInNew" width="16px" height="16px" style={{ fill: "var(--accent-1)" }} />
          </button>
        ) : undefined
      }
      isExpanded={isExpanded}
      onToggleExpand={isFullscreen ? undefined : () => setIsExpanded((prev) => !prev)}
      isFullscreen={isFullscreen}
      onToggleFullscreen={() => setIsFullscreen((prev) => !prev)}
      onClose={handleClose}
    />
  );

  // === Modal (navbar panel) layout ===
  return (
    <>
      <ChatPanelShell
        variant={isFullscreen ? "fullscreen" : isExpanded ? "expanded" : "default"}
        onOverlayClick={handleClose}
        showOverlay={!beside || isExpanded || isFullscreen}
        className={besideAlter ? chatUiStyle.panelBesideAlter : undefined}
      >
        {split ? (
          <div className={`${style.chat_window} ${style.chat_split}`}>
            {showSplitList && (
              <div className={style.split_list}>
                <div className={`${style.split_list_title} ${style.split_list_title_row}`}>
                  {i18n.t("common:msgr.title")}
                  {listToggle}
                </div>
                {chatListContent}
              </div>
            )}
            <div className={style.split_conversation}>
              {panelHeader}
              {boardConversation ?? splitConversation}
            </div>
          </div>
        ) : (
          <>
            {panelHeader}
            {chatContent}
          </>
        )}
      </ChatPanelShell>

      {showNewChat && (
        <NewChat
          onClose={() => setShowNewChat(false)}
          onChatCreated={handleNewChatComplete}
        />
      )}

      {showStorage && room && (
        <ChatFileStorage roomId={room._id} onClose={() => setShowStorage(false)} />
      )}

    </>
  );
};

export default ChatWindow;
