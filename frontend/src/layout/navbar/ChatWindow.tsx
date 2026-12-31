import i18n from "i18n";
import { formatDateWith, formatTimeWith } from "i18n/format";
import { screenDayKey } from "i18n/schoolTime";
import { BOARD_TAB, boardTabNameAt } from "utils/boardTabs";
import { useCallback, useEffect, useRef, useState, DragEvent, ClipboardEvent } from "react";
import { Socket } from "socket.io-client";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TChatRoom, TChatMessage } from "types/chat";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import DriveAttach from "components/drive/attach/DriveAttach";
import NewChat from "./NewChat";
import ChatMessageContent from "./ChatMessageContent";
import ImageLightbox from "./ImageLightbox";
import ChatFileStorage from "./ChatFileStorage";
import ChatRoomListPanel from "./chatWindow/ChatRoomListPanel";
import ChatRoomMenu from "./chatWindow/ChatRoomMenu";
import BoardChatInline from "./chatWindow/BoardChatInline";
import { findDirectRoom, roomDraftKey } from "./chatWindow/directRoom";
import { useChatRoomActions } from "./chatWindow/useChatRoomActions";
import { useChatSplitLayout } from "./chatWindow/useChatSplitLayout";
import { SidebarIcon } from "./chatUi/PanelIcons";
import { useSocketReconnect } from "./chatUi/useSocketReconnect";
import { useBubbleLongPress } from "./chatUi/useBubbleLongPress";
import { useDirectChatEdit } from "./chatUi/useDirectChatEdit";
import BoardChatEditBanner from "pages/boards/altBoard/BoardChatEditBanner";
import { useBoardChatDraft } from "pages/boards/altBoard/useBoardChatDraft";
import { markChatRoomOpen } from "utils/activeChatRoom";
import { rememberBoardChatDraft } from "utils/boardChatMemory";
import { requestChatRoomsReload } from "utils/chatRoomsReload";
import { directPartnerOf } from "utils/directChats";
import { useResumeRefresh } from "utils/resumeRefresh";
import {
  ChatPanelShell,
  ChatPanelHeader,
  ChatEmptyState,
  ChatInputBar,
  ChatMessageBubble,
  ChatMessageActions,
  ChatReactionBar,
  ChatEmojiPicker,
  chatUiStyle,
} from "./chatUi";
import {
  canQuoteOrReact,
  countUnreadForMessage,
  formatQuotePrefix,
} from "./chatUi/chatMessageExtras";
import {
  patchParticipantsReadAt,
  useChatExtrasSocket,
  useChatReactionToggle,
} from "./chatUi/useChatExtras";
import style from "./chat.module.scss";
import { avatarFallback, profileSrc } from "utils/avatarFallback";

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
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

const ChatWindow = ({ room: initialRoom, boardRoom = null, onBoardRoomSelect, initialFullscreen, beside, rooms, boardRooms = [], archivedRooms = [], socket, onClose, onRoomSelect, onRoomUpdated, onNewChatCreated, onRoomLeft }: Props) => {
  const { currentUser } = useAuth();
  const { designStyle } = useTheme();
  // 새 디자인 스타일: 말풍선 정리(시간은 묶음 끝 옆에만, 1:1은 이름·아이디 생략)
  const compact = designStyle === "modern";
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
  const [isSending, setIsSending] = useState(false);
  const [showChatList, setShowChatList] = useState(!initialRoom && !boardRoom);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showStorage, setShowStorage] = useState(false);
  const [isExpanded, setIsExpanded] = useState(!!initialFullscreen);
  const [isFullscreen, setIsFullscreen] = useState(!!initialFullscreen);
  const { listCollapsed, toggleListCollapsed, narrow } = useChatSplitLayout();
  // File upload states
  const [isDragging, setIsDragging] = useState(false);
  const [previewFile, setPreviewFile] = useState<{
    file: File;
    preview: string;
    type: "image" | "file";
  } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [inputFocusNonce, setInputFocusNonce] = useState(0);
  const [emojiPicker, setEmojiPicker] = useState<{
    messageId: string;
    anchor: DOMRect;
  } | null>(null);
  const [activeActionId, setActiveActionId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const press = useBubbleLongPress(setActiveActionId);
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
    setPreviewFile(null);
    setIsTyping(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 방을 옮길 때만
  }, [draftKey]);

  const canChat = true;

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
    loadMessages();
  };
  useSocketReconnect(socket, () => catchUpRef.current());
  useResumeRefresh(() => catchUpRef.current());

  const loadMessages = async () => {
    if (!room) return;
    try {
      const { messages } = await ChatAPI.RChatMessages({
        params: { roomId: room._id },
      });
      if (roomRef.current?._id !== room._id) return;
      setMessages(messages);
      setIsLoading(false);
      scrollToBottom();

      // 읽음 처리 뒤 상단바 목록·뱃지를 다시 맞춘다
      await ChatAPI.UChatRoomRead({ params: { roomId: room._id } });
      requestChatRoomsReload();
    } catch (err) {
      ALERT_ERROR(err);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!room) return;
    if (!room._id) {
      setMessages([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    loadMessages();
  }, [room?._id]);

  // Scroll to bottom after messages render (isLoading → false)
  useEffect(() => {
    if (!isLoading && messages.length > 0) {
      scrollToBottom(true);
    }
  }, [isLoading]);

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
        scrollToBottom();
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
    const prefix = formatQuotePrefix(
      message.senderName,
      message,
      message.createdAt
    );
    setNewMessage((prev) => (prev.startsWith(prefix) ? prev : prefix + prev));
    setInputFocusNonce((n) => n + 1);
    setActiveActionId(null);
  };

  const scrollToBottom = (instant?: boolean) => {
    setTimeout(() => {
      if (instant) {
        messagesEndRef.current?.scrollIntoView(false);
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
    }, 50);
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
    scrollToBottom();
  };

  const busy = isSending || edit.isSaving;
  const handleSend = async () => {
    if (edit.editing) {
      await edit.submit();
      return;
    }
    if (!room || !newMessage.trim() || busy || !canChat) return;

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

  // File handling functions
  const handleDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          handleFileSelect(file);
          break;
        }
      }
    }
  };

  const handleFileSelect = (file: File) => {
    const isImage = file.type.startsWith("image/");
    const maxSize = isImage ? 10 * 1024 * 1024 : 20 * 1024 * 1024;

    if (file.size > maxSize) {
      alert(i18n.t("common:msgr.fileTooLarge", { max: isImage ? "10MB" : "20MB" }));
      return;
    }

    const preview = isImage ? URL.createObjectURL(file) : "";
    setPreviewFile({
      file,
      preview,
      type: isImage ? "image" : "file",
    });
  };

  const handleFileUpload = async () => {
    if (!previewFile || !room || isUploading) return;

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", previewFile.file);

      const to = await roomToSend(room);
      const { attachment } = await ChatAPI.CChatFileUpload({
        params: { roomId: to._id },
        data: formData,
      });

      const { message } = await ChatAPI.CChatMessage({
        params: { roomId: to._id },
        data: {
          content: previewFile.file.name,
          messageType: previewFile.type,
          attachment,
        },
      });

      if (!movedFrom(draftKey)) setPreviewFile(null);
      showSent(to, message);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsUploading(false);
    }
  };

  const cancelFilePreview = () => {
    if (previewFile?.preview) {
      URL.revokeObjectURL(previewFile.preview);
    }
    setPreviewFile(null);
  };

  const handleFileDownload = async (msg: TChatMessage) => {
    if (!msg.attachment?.url) return;
    window.open(msg.attachment.url, "_blank");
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

  const formatMessageTime = (dateString: string) => {
    const date = new Date(dateString);
    return formatTimeWith(date, {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatMessageDate = (dateString: string) => {
    const date = new Date(dateString);
    return formatDateWith(date, {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "long",
    });
  };

  const shouldShowDate = (index: number) => {
    if (index === 0) return true;
    const currentDate = screenDayKey(messages[index].createdAt);
    const prevDate = screenDayKey(messages[index - 1].createdAt);
    return currentDate !== prevDate;
  };

  // Message grouping: determines if this message starts a new sender group
  const isGroupStart = (index: number) => {
    if (index === 0) return true;
    if (shouldShowDate(index)) return true;
    const current = messages[index];
    const prev = messages[index - 1];
    if (current.sender !== prev.sender) return true;
    // Break group if more than 2 minutes apart
    const timeDiff = new Date(current.createdAt).getTime() - new Date(prev.createdAt).getTime();
    if (timeDiff > 2 * 60 * 1000) return true;
    return false;
  };

  const isGroupEnd = (index: number) =>
    index === messages.length - 1 || isGroupStart(index + 1);

  const getSenderProfile = (senderId: string, senderName?: string) => {
    const participant = room?.participants.find((p) => p.user === senderId);
    return profileSrc(participant?.profile, participant?.userName || senderName, senderId);
  };

  // 모던 + 크게 보기, 또는 전체 화면: 목록과 대화를 나란히 (2단).
  // 좁은 화면(휴대폰)에서는 나란히 두면 대화 칸이 너무 좁아 한 칸씩 보여 준다.
  const hasConversation = !!room || !!boardRoom;
  const split = ((compact && isExpanded) || isFullscreen) && !narrow;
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

  // Chat conversation view
  const chatConversationContent = room ? (
    <>
      <div className={style.messages_container}>
        {isLoading ? (
          <div className={style.loading}>{i18n.t("common:msgr.loading")}</div>
        ) : messages.length === 0 ? (
          <ChatEmptyState
            icon={
              <Svg
                type="send"
                width="40px"
                height="40px"
                style={{ fill: "var(--accent-4, #ccc)" }}
              />
            }
            title={i18n.t("common:msgr.empty")}
            subtitle={i18n.t("common:msgr.first")}
          />
        ) : (
          messages.map((msg, index) => {
            const groupStart = isGroupStart(index);
            const isOwn = msg.sender === currentUser?._id;
            const showTime = !compact || isGroupEnd(index);
            const hideSender = compact && room.type === "direct";
            return (
              <div key={msg._id}>
                {shouldShowDate(index) && (
                  <div className={style.date_divider}>
                    <span>{formatMessageDate(msg.createdAt)}</span>
                  </div>
                )}
                <div
                  className={`${style.message_wrapper} ${isOwn ? style.own : ""} ${
                    groupStart ? style.group_start : style.group_continuation
                  } ${chatUiStyle.messageExtras} ${
                    activeActionId === msg._id ? chatUiStyle.actionsVisible : ""
                  }`}
                  onPointerDown={() => {
                    if (canQuoteOrReact(msg) || (isOwn && !msg.isDeleted)) press.onPointerDown(msg._id);
                  }}
                  onPointerUp={press.onPointerUp}
                  onPointerLeave={press.onPointerUp}
                >
                  {!isOwn && groupStart && (
                    <img
                      src={msg.senderProfile || getSenderProfile(msg.sender, msg.senderName)}
                      alt={msg.senderName}
                      className={style.sender_avatar}
                    />
                  )}
                  <div
                    className={`${chatUiStyle.messageStack} ${style.message_stack} ${
                      isOwn ? chatUiStyle.messageStackOwn : ""
                    }`}
                  >
                    <ChatMessageBubble
                      variant={isOwn ? "own" : "other"}
                      metaOutside={compact}
                      time={
                        showTime ? formatMessageTime(msg.createdAt) : undefined
                      }
                      unreadCount={
                        isOwn && room
                          ? countUnreadForMessage(msg, room.participants)
                          : 0
                      }
                      sender={
                        !isOwn && groupStart && !hideSender ? (
                          <>
                            {msg.senderName}
                            {compact ? null : (
                              <span className={style.sender_id}>
                                ({msg.senderId})
                              </span>
                            )}
                          </>
                        ) : undefined
                      }
                      className={msg.isDeleted ? chatUiStyle.bubbleDeleted : ""}
                      actions={
                        canQuoteOrReact(msg) || (isOwn && !msg.isDeleted) ? (
                          <ChatMessageActions
                            isOwn={isOwn}
                            onReply={() => handleReply(msg)}
                            onPresetEmoji={(emoji) =>
                              handleToggleReaction(msg, emoji)
                            }
                            onOpenPicker={(anchor) =>
                              setEmojiPicker({ messageId: msg._id, anchor })
                            }
                            onDelete={
                              isOwn && !msg.isDeleted
                                ? () => handleDeleteMessage(msg._id)
                                : undefined
                            }
                            onEdit={
                              isOwn && !msg.isDeleted && msg.messageType === "text"
                                ? () => {
                                    setActiveActionId(null);
                                    edit.start(msg);
                                  }
                                : undefined
                            }
                          />
                        ) : undefined
                      }
                    >
                      {msg.isDeleted ? (
                        <span className={style.deleted_text}>
                          {i18n.t("common:msgr.deleted")}
                        </span>
                      ) : (
                        <ChatMessageContent
                          message={msg}
                          onImageClick={(url) => setLightboxImage(url)}
                          onFileDownload={handleFileDownload}
                          tone={isOwn ? "own" : "other"}
                        />
                      )}
                    </ChatMessageBubble>
                    <ChatReactionBar
                      reactions={msg.reactions}
                      currentUserId={currentUser?._id}
                      disabled={!canQuoteOrReact(msg)}
                      alignEnd={isOwn}
                      onToggle={(emoji) => handleToggleReaction(msg, emoji)}
                      onAdd={(anchor) =>
                        setEmojiPicker({ messageId: msg._id, anchor })
                      }
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
        {isTyping && (
          <div className={style.typing}>
            <div className={style.typing_dots}>
              <span /><span /><span />
            </div>
            {i18n.t("common:msgr.typing", { name: isTyping.userName })}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div
        className={`${style.input_container} ${isDragging ? style.dragging : ""}`}
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
      >
        {/* File Preview Modal */}
        {previewFile && (
          <div className={style.file_preview_modal}>
            {previewFile.type === "image" ? (
              <img src={previewFile.preview} alt="Preview" className={style.preview_image} />
            ) : (
              <div className={style.file_info}>
                <Svg type="file" width="32px" height="32px" />
                <div className={style.file_details}>
                  <span className={style.file_name}>{previewFile.file.name}</span>
                  <span className={style.file_size}>{formatFileSize(previewFile.file.size)}</span>
                </div>
              </div>
            )}
            <div className={style.preview_actions}>
              <Button type="ghost" onClick={cancelFilePreview} disabled={isUploading}>
                {i18n.t("common:msgr.cancel")}
              </Button>
              <Button type="ghost" onClick={handleFileUpload} disabled={isUploading}>
                {isUploading ? i18n.t("common:msgr.uploading") : i18n.t("common:msgr.sendFile")}
              </Button>
            </div>
          </div>
        )}

        {/* Drag Overlay */}
        {isDragging && (
          <div className={style.drag_overlay}>
            <Svg type="upload" width="32px" height="32px" />
            <span>{i18n.t("common:msgr.dropHere")}</span>
          </div>
        )}

        {canChat ? (
          <div className={style.composer_wrap}>
            {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              accept="image/*,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,.json,.md"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleFileSelect(e.target.files[0]);
                  e.target.value = "";
                }
              }}
            />
            <ChatInputBar
              bare
              autoFocus={!showStorage}
              value={newMessage}
              onChange={setNewMessage}
              onSend={handleSend}
              onKeyDown={edit.keyDownWhileEditing(handleSend)}
              placeholder={edit.editing ? i18n.t("common:msgr.editPlaceholder") : i18n.t("common:msgr.placeholder")}
              sendDisabled={busy || !newMessage.trim()}
              sendActive={!!newMessage.trim()}
              sendTitle={edit.editing ? i18n.t("common:msgr.edit") : i18n.t("common:msgr.sendFile")}
              focusNonce={inputFocusNonce}
              onKeyUp={handleTyping}
              onPaste={handlePaste}
              leftSlot={
                <>
                  <button
                    type="button"
                    className={chatUiStyle.slotBtn}
                    onClick={() => fileInputRef.current?.click()}
                    title={i18n.t("common:msgr.attach")}
                  >
                    <Svg type="paperclip" width="20px" height="20px" />
                  </button>
                  <DriveAttach iconOnly className={chatUiStyle.slotBtn} max={1} onFiles={([file]) => handleFileSelect(file)} />
                </>
              }
            />
          </div>
        ) : (
          <div className={style.chat_disabled}>
            {i18n.t("common:msgr.disabled")}
          </div>
        )}
      </div>
    </>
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
        inConversation && room && !(compact && room.type === "direct")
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

      {lightboxImage && (
        <ImageLightbox
          imageUrl={lightboxImage}
          onClose={() => setLightboxImage(null)}
        />
      )}

      {emojiPicker && (
        <ChatEmojiPicker
          anchor={emojiPicker.anchor}
          onClose={() => setEmojiPicker(null)}
          onSelect={(emoji) => {
            const msg = messages.find((m) => m._id === emojiPicker.messageId);
            if (msg) handleToggleReaction(msg, emoji);
          }}
        />
      )}
    </>
  );
};

export default ChatWindow;
