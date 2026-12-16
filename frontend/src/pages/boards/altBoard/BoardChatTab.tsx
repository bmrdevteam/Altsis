import { useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { Socket } from "socket.io-client";
import { TBoard } from "types/board";
import { TChatMessage, TChatRoom, TChatParticipant } from "types/chat";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2 from "hooks/useAPIv2";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { buildBoardChatSnapshot } from "utils/alterChatSnapshot";
import { requestChatRoomsReload } from "utils/chatRoomsReload";
import ChatMessageContent from "layout/navbar/ChatMessageContent";
import ImageLightbox from "layout/navbar/ImageLightbox";
import { ChatInputBar, ChatMessageActions, ChatReactionBar, ChatEmojiPicker, chatUiStyle } from "layout/navbar/chatUi";
import {
  canQuoteOrReact,
  countUnreadForMessage,
  formatQuotePrefix,
  applyParticipantReadAt,
} from "layout/navbar/chatUi/chatMessageExtras";
import {
  useChatExtrasSocket,
  useChatReactionToggle,
} from "layout/navbar/chatUi/useChatExtras";
import Svg from "assets/svg/Svg";
import defaultProfilePic from "assets/img/default_profile.png";
import style from "./boardChat.module.scss";
import BoardTeamRoomMembersModal from "./BoardTeamRoomMembersModal";
import ChatSenderLine from "./ChatSenderLine";
import { formatDate, formatFileSize, formatTime, isGroupStart, isSameDay, mergeMessages } from "./boardChatFormat";
import { markChatRoomOpen } from "utils/activeChatRoom";
import { useResumeRefresh } from "utils/resumeRefresh";
import { useSocketReconnect } from "layout/navbar/chatUi/useSocketReconnect";
import BoardChatSearchPanel from "./BoardChatSearchPanel";
import BoardChatMentionSuggest, { TMentionCandidate } from "./BoardChatMentionSuggest";
import { useBoardChatScroll } from "./useBoardChatScroll";
import { activeMentionQuery, boardChatMessageDomId, firstUnreadMessageId, insertMention, mentionsName } from "./boardChatWorkspace";
import ws from "./boardChatWorkspace.module.scss";
import BoardChatNoticeBar from "./BoardChatNoticeBar";
import BoardChatEditBanner from "./BoardChatEditBanner";
import BoardChatMuteButton from "./BoardChatMuteButton";
import { useBoardChatEdit } from "./useBoardChatEdit";
import { useBoardChatNotice } from "./useBoardChatNotice";

type BoardMember = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

type Props = {
  board: TBoard;
  roomId: string;
  roomName: string;
  isGeneral?: boolean;
  room?: TChatRoom | null;
  boardMembers?: BoardMember[];
  canManageMembers?: boolean;
  socket: Socket | null;
  onOpenNav?: () => void;
  /** 머리글 오른쪽에 더 둘 버튼(전체 화면 등) */
  headerActions?: ReactNode;
  onNewMessage?: () => void;
  onRoomRead?: () => void;
  onRoomUpdated?: (room: TChatRoom) => void;
  onLeftRoom?: () => void;
};

const BoardChatTab = ({
  board,
  roomId,
  roomName,
  isGeneral,
  room,
  boardMembers = [],
  canManageMembers,
  socket,
  onOpenNav,
  headerActions,
  onNewMessage,
  onRoomRead,
  onRoomUpdated,
  onLeftRoom,
}: Props) => {
  const { currentUser } = useAuth();
  // 새 디자인 스타일: 시간을 묶음 마지막 말풍선 옆에 둔다
  const compact = useTheme().designStyle === "modern";
  const { BoardChatAPI } = useAPIv2();
  const [messages, setMessages] = useState<TChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  /** 방을 열 때 안 읽은 첫 메시지 ("여기서부터 안 읽음") */
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);

  // Typing
  const [typingUsers, setTypingUsers] = useState<
    { userId: string; userName: string }[]
  >([]);
  const typingTimeoutRef = useRef<Record<string, NodeJS.Timeout>>({});

  // File upload
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Image lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Touch: show delete only for the active message
  const [activeDeleteId, setActiveDeleteId] = useState<string | null>(null);
  const [inputFocusNonce, setInputFocusNonce] = useState(0);
  const [emojiPicker, setEmojiPicker] = useState<{
    messageId: string;
    anchor: DOMRect;
  } | null>(null);
  const [readParticipants, setReadParticipants] = useState<TChatParticipant[]>(
    room?.participants || []
  );
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  // Scroll
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesAreaRef = useRef<HTMLDivElement>(null);

  useRegisterAlterSnapshot({
    pageType: "board-chat",
    label: `${board.name || "보드"} · ${roomName}`,
    boardId: board._id,
    boardName: board.name,
    getChatSnapshot: (opts) =>
      buildBoardChatSnapshot({
        messages,
        roomName,
        isGeneral,
        boardName: board.name,
        dataExpand: opts?.dataExpand,
      }),
  });
  const notice = useBoardChatNotice({
    boardId: board._id,
    roomId,
    room,
    socket,
    onRoomUpdated,
  });
  const edit = useBoardChatEdit({
    boardId: board._id,
    roomId,
    input: newMessage,
    setInput: setNewMessage,
    setMessages,
    onNoticeChange: notice.setNotice,
    focusInput: () => setInputFocusNonce((n) => n + 1),
  });
  const { newBelow, handleScroll: trackScroll, jumpToLatest, flashMessage } =
    useBoardChatScroll({
      areaRef: messagesAreaRef,
      endRef: messagesEndRef,
      messages,
      myObjectId: currentUser?._id,
      firstUnreadId,
      resetKey: roomId,
    });

  // Load messages for selected room
  useEffect(() => {
    if (!board._id || !roomId) return;

    setIsLoading(true);
    setMessages([]);
    setNewMessage("");
    setPendingFile(null);
    setTypingUsers([]);
    setHasMore(true);
    setShowSearch(false);
    setFirstUnreadId(null);
    const myLastReadAt = room?.participants?.find(
      (p) => p.user === currentUser?._id
    )?.lastReadAt;

    BoardChatAPI.RBoardChatMessages({
      params: { boardId: board._id, roomId },
      query: { limit: 50 },
    })
      .then(({ messages: loadedMessages }) => {
        setMessages(loadedMessages);
        setFirstUnreadId(
          firstUnreadMessageId(loadedMessages, currentUser?._id, myLastReadAt)
        );
        setHasMore(loadedMessages.length >= 50);
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, [board._id, roomId]);

  // 열린 방: 상단바가 읽음 전에 뱃지를 다시 올리지 않게
  useEffect(() => (roomId ? markChatRoomOpen(roomId) : undefined), [roomId]);

  // 휴대폰이 잠들었다 깨거나(소켓 다시 연결) 화면으로 돌아오면 방에 다시 들어가고 놓친 메시지를 받아 읽음 처리한다
  const catchUpRef = useRef(() => {});
  useSocketReconnect(socket, () => catchUpRef.current());
  useResumeRefresh(() => catchUpRef.current());
  catchUpRef.current = () => {
    if (!board._id || !roomId) return;
    socket?.emit("join_room", { roomId });
    BoardChatAPI.RBoardChatMessages({ params: { boardId: board._id, roomId }, query: { limit: 50 } })
      .then(({ messages: latest }) => setMessages((prev) => mergeMessages(prev, latest)))
      .then(() => BoardChatAPI.UBoardChatRead({ params: { boardId: board._id, roomId } }))
      .then(() => {
        onRoomRead?.();
        requestChatRoomsReload();
      })
      .catch(() => {});
  };

  // Join/leave socket room
  useEffect(() => {
    if (!socket || !roomId) return;

    socket.emit("join_room", { roomId });

    return () => {
      socket.emit("leave_room", { roomId });
    };
  }, [socket, roomId]);

  // Socket event listeners
  useEffect(() => {
    if (!socket || !roomId) return;

    const handleNewMessage = (data: {
      room: string;
      message: TChatMessage;
    }) => {
      if (data.room === roomId) {
        setMessages((prev) => [...prev, data.message]);
        onNewMessage?.();
        // 화면이 꺼져 있으면 읽지 않은 채로 둔다(다시 켜질 때 읽음) — 알림·뱃지가 남아 있어야 한다
        if (document.visibilityState !== "visible") return;
        BoardChatAPI.UBoardChatRead({ params: { boardId: board._id, roomId } })
          .then(() => {
            onRoomRead?.();
            requestChatRoomsReload();
          })
          .catch(() => {});
      }
    };

    const handleTyping = (data: {
      roomId: string;
      userId: string;
      userName: string;
      isTyping: boolean;
    }) => {
      if (data.roomId !== roomId) return;
      if (data.userId === currentUser?.userId) return;

      if (data.isTyping) {
        setTypingUsers((prev) => {
          if (prev.some((u) => u.userId === data.userId)) return prev;
          return [...prev, { userId: data.userId, userName: data.userName }];
        });
        if (typingTimeoutRef.current[data.userId]) {
          clearTimeout(typingTimeoutRef.current[data.userId]);
        }
        typingTimeoutRef.current[data.userId] = setTimeout(() => {
          setTypingUsers((prev) =>
            prev.filter((u) => u.userId !== data.userId)
          );
        }, 3000);
      } else {
        setTypingUsers((prev) =>
          prev.filter((u) => u.userId !== data.userId)
        );
      }
    };

    const handleMessageDeleted = (data: {
      room: string;
      messageId: string;
    }) => {
      if (data.room === roomId) {
        setMessages((prev) =>
          prev.map((m) =>
            m._id === data.messageId ? { ...m, isDeleted: true } : m
          )
        );
      }
    };

    socket.on("new_message", handleNewMessage);
    socket.on("user_typing", handleTyping);
    socket.on("message_deleted", handleMessageDeleted);

    return () => {
      socket.off("new_message", handleNewMessage);
      socket.off("user_typing", handleTyping);
      socket.off("message_deleted", handleMessageDeleted);
    };
  }, [socket, roomId, currentUser?.userId, board._id]);

  useEffect(() => {
    setReadParticipants(room?.participants || []);
  }, [room?._id, room?.updatedAt]);

  const requestToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      return BoardChatAPI.UBoardChatMessageReaction({
        params: { boardId: board._id, roomId, messageId },
        data: { emoji },
      });
    },
    [BoardChatAPI, board._id, roomId]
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

  useChatExtrasSocket({
    socket,
    roomId,
    setMessages,
    onRoomRead: (userId, lastReadAt) => {
      setReadParticipants((prev) =>
        applyParticipantReadAt(prev, userId, lastReadAt)
      );
    },
  });

  const handleReply = (message: TChatMessage) => {
    const prefix = formatQuotePrefix(
      message.senderName,
      message,
      message.createdAt
    );
    setNewMessage((prev) => (prev.startsWith(prefix) ? prev : prefix + prev));
    setInputFocusNonce((n) => n + 1);
    setActiveDeleteId(null);
  };


  // Mark as read when room opens
  useEffect(() => {
    if (!board._id || !roomId) return;
    BoardChatAPI.UBoardChatRead({
      params: { boardId: board._id, roomId },
    })
      .then(() => {
        onRoomRead?.();
        requestChatRoomsReload();
      })
      .catch(() => {});
  }, [board._id, roomId]);

  // Load older messages
  const loadMoreMessages = async () => {
    if (!hasMore || messages.length === 0) return;
    const area = messagesAreaRef.current;
    const prevScrollHeight = area?.scrollHeight || 0;

    const { messages: olderMessages } = await BoardChatAPI.RBoardChatMessages({
      params: { boardId: board._id, roomId },
      query: { limit: 50, before: messages[0].createdAt },
    });

    if (olderMessages.length < 50) setHasMore(false);
    setMessages((prev) => [...olderMessages, ...prev]);

    requestAnimationFrame(() => {
      if (area) {
        area.scrollTop = area.scrollHeight - prevScrollHeight;
      }
    });
  };

  // Handle scroll (load more at top)
  const handleScroll = () => {
    if (trackScroll() && hasMore) loadMoreMessages();
  };

  // 찾기 결과로 옮겨 간다. 아직 안 불러온 옛 메시지면 거기까지 더 불러온다(최대 600개).
  const handleJumpToMessage = async (
    target: Pick<TChatMessage, "_id" | "createdAt">
  ) => {
    if (flashMessage(target._id)) return true;
    let loaded = messages;
    for (let round = 0; round < 6 && loaded.length > 0; round += 1) {
      if (loaded.some((m) => m._id === target._id)) break;
      if (new Date(loaded[0].createdAt) < new Date(target.createdAt)) break;
      const { messages: older } = await BoardChatAPI.RBoardChatMessages({
        params: { boardId: board._id, roomId },
        query: { limit: 100, before: loaded[0].createdAt },
      });
      if (older.length === 0) break;
      loaded = [...older, ...loaded];
    }
    if (!loaded.some((m) => m._id === target._id)) return false;
    setMessages(loaded);
    await new Promise((resolve) => window.setTimeout(resolve, 60));
    return flashMessage(target._id);
  };

  const mentionQuery = activeMentionQuery(newMessage);
  const mentionPool: TMentionCandidate[] = isGeneral ? boardMembers : room?.participants || [];
  const mentionCandidates = mentionPool.filter((m) => m.user !== currentUser?._id);

  // Send message
  const handleSend = async () => {
    if (isSending) return;

    // File upload
    if (pendingFile) {
      setIsSending(true);
      try {
        const formData = new FormData();
        formData.append("file", pendingFile);
        const { attachment } = await BoardChatAPI.CBoardChatFileUpload({
          params: { boardId: board._id, roomId },
          data: formData,
        });
        const isImage = pendingFile.type.startsWith("image/");
        const { message } = await BoardChatAPI.CBoardChatMessage({
          params: { boardId: board._id, roomId },
          data: {
            content: isImage ? "[이미지]" : pendingFile.name,
            messageType: isImage ? "image" : "file",
            attachment,
          },
        });
        setMessages((prev) => [...prev, message]);
        setPendingFile(null);
      } catch {
        // error handled by useAPIv2
      }
      setIsSending(false);
      return;
    }

    // 메시지 고치는 중이면 보내지 않고 고친다
    if (edit.editing) {
      await edit.submit();
      return;
    }

    // Text message
    const text = newMessage.trim();
    if (!text) return;

    setIsSending(true);
    setNewMessage("");

    try {
      const { message } = await BoardChatAPI.CBoardChatMessage({
        params: { boardId: board._id, roomId },
        data: { content: text },
      });
      setMessages((prev) => [...prev, message]);
    } catch {
      setNewMessage(text); // restore on failure
    }

    setIsSending(false);

    if (socket && roomId) {
      socket.emit("typing", {
        roomId,
        userId: currentUser?.userId,
        userName: currentUser?.userName,
        isTyping: false,
      });
    }
  };

  // Delete message
  const handleDeleteMessage = async (messageId: string) => {
    try {
      await BoardChatAPI.DBoardChatMessage({
        params: { boardId: board._id, roomId, messageId },
      });
      setMessages((prev) =>
        prev.map((m) =>
          m._id === messageId ? { ...m, isDeleted: true } : m
        )
      );
      setActiveDeleteId(null);
    } catch {
      window.alert("메시지 삭제에 실패했습니다.");
    }
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current != null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => () => clearLongPressTimer(), []);

  const handleOwnBubblePointerDown = (messageId: string) => {
    longPressTriggeredRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setActiveDeleteId(messageId);
    }, 450);
  };

  const handleOwnBubblePointerUp = () => {
    clearLongPressTimer();
  };

  const handleOwnBubbleClick = (messageId: string) => {
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    // Touch / no-hover: tap toggles delete affordance
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(hover: hover)").matches
    ) {
      return;
    }
    setActiveDeleteId((prev) => (prev === messageId ? null : messageId));
  };

  // Typing indicator emit
  const lastTypingRef = useRef(0);
  const handleInputChange = (value: string) => {
    setNewMessage(value);

    if (socket && roomId && Date.now() - lastTypingRef.current > 2000) {
      socket.emit("typing", {
        roomId,
        userId: currentUser?.userId,
        userName: currentUser?.userName,
        isTyping: true,
      });
      lastTypingRef.current = Date.now();
    }
  };

  // Clipboard paste
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of Array.from(items)) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          setPendingFile(file);
          break;
        }
      }
    }
  };

  // Drag & drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) setPendingFile(file);
  };

  // File input
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPendingFile(file);
    e.target.value = "";
  };

  // File download
  const handleFileDownload = (message: TChatMessage) => {
    if (message.attachment?.url) {
      window.open(message.attachment.url, "_blank");
    }
  };

  const participants: TChatParticipant[] = room?.participants || [];

  if (isLoading) {
    return (
      <div className={style.container} style={{ height: "100%", minHeight: 0, border: "none", borderRadius: 0 }}>
        <div className={style.loading}>채팅을 불러오는 중...</div>
      </div>
    );
  }

  return (
    <div
      className={style.container}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{ position: "relative", height: "100%", minHeight: 0, border: "none", borderRadius: 0 }}
    >
      <div className={style.room_header}>
        <span className={style.room_header_title}>
          {roomName}
          {!isGeneral && (
            <span className={style.room_private_badge}>비공개</span>
          )}
          {compact && isGeneral && boardMembers.length > 0 && (
            <span className={style.room_member_count}>
              멤버 {boardMembers.length}
            </span>
          )}
        </span>
        <div className={style.room_header_actions}>
          {!isGeneral && (
            <button
              type="button"
              className={style.room_header_btn}
              onClick={() => setShowMembersModal(true)}
            >
              멤버 {participants.length}
            </button>
          )}
          {room && (
            <BoardChatMuteButton
              boardId={board._id}
              room={room}
              onRoomUpdated={onRoomUpdated}
            />
          )}
          <button
            type="button"
            className={style.nav_btn}
            onClick={() => setShowSearch((v) => !v)}
            aria-label="이 방에서 찾기"
            title="이 방에서 찾기"
          >
            <Svg type="search" width="18px" height="18px" />
          </button>
          {headerActions}
          {onOpenNav && (
            <button
              type="button"
              className={style.nav_btn}
              onClick={onOpenNav}
              aria-label="채팅 목록"
              title="채팅 목록"
            >
              <Svg type="menu" width="18px" height="18px" />
            </button>
          )}
        </div>
      </div>

      {notice.notice && (
        <BoardChatNoticeBar
          notice={notice.notice}
          canManage={canManageMembers}
          onOpen={() => {
            const target = notice.notice;
            if (!target) return;
            handleJumpToMessage({
              _id: target.message,
              createdAt: target.sentAt || new Date(0).toISOString(),
            }).then((found) => {
              if (!found) window.alert("공지 메시지를 찾지 못했어요.");
            });
          }}
          onUnpin={notice.unpin}
        />
      )}

      {showSearch && (
        <BoardChatSearchPanel
          boardId={board._id}
          roomId={roomId}
          onJump={handleJumpToMessage}
          onClose={() => setShowSearch(false)}
        />
      )}

      {isDragging && (
        <div className={style.drag_overlay}>
          <span>파일을 여기에 놓으세요</span>
        </div>
      )}

      {/* Messages */}
      <div className={ws.messages_wrap}>
      <div
        className={style.messages_area}
        ref={messagesAreaRef}
        onScroll={handleScroll}
        onClick={() => setActiveDeleteId(null)}
      >
        {messages.length === 0 ? (
          <div className={style.empty_state}>
            첫 메시지를 보내보세요!
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = messages[idx - 1];
            const showDate = !prevMsg || !isSameDay(prevMsg.createdAt, msg.createdAt);
            const groupStart = isGroupStart(msg, prevMsg);
            const isMine = msg.sender === currentUser?._id;
            const nextMsg = messages[idx + 1];
            const groupEnd =
              !nextMsg ||
              nextMsg.messageType === "system" ||
              !isSameDay(msg.createdAt, nextMsg.createdAt) ||
              isGroupStart(nextMsg, msg);
            const timeHere = compact ? groupEnd : groupStart;
            const unread = isMine
              ? countUnreadForMessage(msg, readParticipants)
              : 0;
            const timeMeta = (
              <div className={style.message_time_meta}>
                {unread > 0 ? (
                  <span className={chatUiStyle.unreadCount}>{unread}</span>
                ) : null}
                <div className={style.message_time}>
                  {formatTime(msg.createdAt)}
                </div>
              </div>
            );

            return (
              <div key={msg._id} id={boardChatMessageDomId(msg._id)}>
                {showDate && (
                  <div className={style.date_divider}>
                    <span>{formatDate(msg.createdAt)}</span>
                  </div>
                )}
                {msg._id === firstUnreadId && (
                  <div className={ws.unread_divider}>여기서부터 안 읽음</div>
                )}

                {msg.messageType === "system" ? (
                  <div className={style.system_msg}>{msg.content}</div>
                ) : (
                  <div
                    className={`${style.message_group} ${
                      isMine ? style.mine : ""
                    } ${!groupStart ? style.consecutive : ""} ${
                      activeDeleteId === msg._id ? style.delete_visible : ""
                    } ${chatUiStyle.messageExtras} ${
                      activeDeleteId === msg._id ? chatUiStyle.actionsVisible : ""
                    }`}
                    onClick={(e) => {
                      if (canQuoteOrReact(msg) || isMine) e.stopPropagation();
                    }}
                  >
                    {!isMine &&
                      (groupStart ? (
                        <div className={style.avatar}>
                          <img
                            src={msg.senderProfile || defaultProfilePic}
                            alt=""
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = defaultProfilePic;
                            }}
                          />
                        </div>
                      ) : (
                        <div className={style.avatar_space} />
                      ))}
                    <div
                      className={`${style.message_content} ${
                        !isMine && !msg.isDeleted && mentionsName(msg.content, currentUser?.userName)
                          ? ws.mentioned_me
                          : ""
                      }`}
                    >
                      {groupStart && !isMine && <ChatSenderLine message={msg} />}
                      <div className={style.bubble_wrapper}>
                        <div
                          className={`${style.bubble} ${
                            msg.isDeleted ? style.deleted : ""
                          } ${
                            !msg.isDeleted &&
                            (msg.messageType === "file" ||
                              msg.messageType === "image")
                              ? style.bubble_media
                              : ""
                          }`}
                          onPointerDown={() => {
                            if (canQuoteOrReact(msg) || (isMine && !msg.isDeleted)) {
                              handleOwnBubblePointerDown(msg._id);
                            }
                          }}
                          onPointerUp={handleOwnBubblePointerUp}
                          onPointerLeave={handleOwnBubblePointerUp}
                          onPointerCancel={handleOwnBubblePointerUp}
                          onClick={() => {
                            if (canQuoteOrReact(msg) || (isMine && !msg.isDeleted)) {
                              handleOwnBubbleClick(msg._id);
                            }
                          }}
                        >
                          {msg.isDeleted ? (
                            <span className={style.deleted_text}>
                              삭제된 메시지입니다
                            </span>
                          ) : (
                            <>
                              <ChatMessageContent
                                message={msg}
                                onImageClick={(url) => setLightboxUrl(url)}
                                onFileDownload={handleFileDownload}
                                inBubble
                                tone={isMine ? "own" : "other"}
                              />
                              {msg.isEdited && (
                                <span className={ws.edited_mark}>(수정됨)</span>
                              )}
                            </>
                          )}
                        </div>
                        {compact && timeHere ? timeMeta : null}
                      </div>
                      <ChatReactionBar
                        reactions={msg.reactions}
                        currentUserId={currentUser?._id}
                        disabled={!canQuoteOrReact(msg)}
                        alignEnd={isMine}
                        onToggle={(emoji) => handleToggleReaction(msg, emoji)}
                        onAdd={(anchor) =>
                          setEmojiPicker({ messageId: msg._id, anchor })
                        }
                      />
                      {(!compact && timeHere) ||
                      canQuoteOrReact(msg) ||
                      (isMine && !msg.isDeleted) ? (
                        <div className={style.message_time_row}>
                          {canQuoteOrReact(msg) ||
                          (isMine && !msg.isDeleted) ? (
                            <ChatMessageActions
                              isOwn={isMine}
                              onReply={() => handleReply(msg)}
                              onPresetEmoji={(emoji) =>
                                handleToggleReaction(msg, emoji)
                              }
                              onOpenPicker={(anchor) =>
                                setEmojiPicker({ messageId: msg._id, anchor })
                              }
                              onDelete={
                                isMine && !msg.isDeleted
                                  ? () => handleDeleteMessage(msg._id)
                                  : undefined
                              }
                              onEdit={
                                isMine && !msg.isDeleted && msg.messageType === "text"
                                  ? () => {
                                      setActiveDeleteId(null);
                                      edit.start(msg);
                                    }
                                  : undefined
                              }
                              onPinNotice={
                                canManageMembers && canQuoteOrReact(msg)
                                  ? () => {
                                      setActiveDeleteId(null);
                                      notice.pin(msg);
                                    }
                                  : undefined
                              }
                            />
                          ) : null}
                          {!compact && timeHere ? timeMeta : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div ref={messagesEndRef} />
      </div>
      {newBelow > 0 && (
        <button type="button" className={ws.new_below_btn} onClick={jumpToLatest}>
          새 메시지 {newBelow}개 ↓
        </button>
      )}
      </div>

      {/* Typing indicator */}
      {typingUsers.length > 0 && (
        <div className={style.typing_indicator}>
          {typingUsers.map((u) => u.userName).join(", ")}님이 입력 중...
        </div>
      )}

      {/* File preview modal */}
      {pendingFile && (
        <div className={style.file_preview_modal}>
          {pendingFile.type.startsWith("image/") ? (
            <img
              src={URL.createObjectURL(pendingFile)}
              alt="Preview"
              className={style.preview_image}
            />
          ) : (
            <div className={style.file_info}>
              <Svg type="file" width="32px" height="32px" />
              <div className={style.file_details}>
                <span className={style.file_name}>{pendingFile.name}</span>
                <span className={style.file_size}>
                  {formatFileSize(pendingFile.size)}
                </span>
              </div>
            </div>
          )}
          <div className={style.preview_actions}>
            <button
              className={style.preview_cancel_btn}
              onClick={() => setPendingFile(null)}
              disabled={isSending}
            >
              취소
            </button>
            <button
              className={style.preview_send_btn}
              onClick={handleSend}
              disabled={isSending}
            >
              {isSending ? "업로드 중..." : "전송"}
            </button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className={`${style.input_area} ${ws.composer_wrap}`}>
        {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
        {mentionQuery !== null && (
          <BoardChatMentionSuggest
            query={mentionQuery}
            candidates={mentionCandidates}
            onPick={(c) => {
              setNewMessage((prev) => insertMention(prev, c.userName));
              setInputFocusNonce((n) => n + 1);
            }}
          />
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,.json,.md"
          style={{ display: "none" }}
          onChange={handleFileSelect}
        />
        <ChatInputBar
          bare
          autoFocus
          value={newMessage}
          onChange={handleInputChange}
          onSend={handleSend}
          onPaste={handlePaste}
          onKeyDown={
            edit.editing
              ? (e) => {
                  // 고치는 중: Esc 취소, Enter 저장 (onKeyDown을 넘기면 입력칸의 기본 Enter 처리는 빠진다)
                  if (e.key === "Escape") {
                    e.preventDefault();
                    edit.cancel();
                  } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleSend();
                  }
                }
              : undefined
          }
          placeholder={edit.editing ? "고친 메시지를 입력하세요" : "메시지를 입력하세요..."}
          disabled={isSending || edit.isSaving}
          sendDisabled={isSending || edit.isSaving || (!newMessage.trim() && !pendingFile)}
          sendActive={!!(newMessage.trim() || pendingFile)}
          sendTitle={edit.editing ? "수정" : "전송"}
          focusNonce={inputFocusNonce}
          leftSlot={
            <button
              type="button"
              className={chatUiStyle.slotBtn}
              onClick={() => fileInputRef.current?.click()}
              title="파일 첨부"
            >
              <Svg type="paperclip" width="20px" height="20px" />
            </button>
          }
        />
      </div>

      {/* Image lightbox */}
      {lightboxUrl && (
        <ImageLightbox
          imageUrl={lightboxUrl}
          onClose={() => setLightboxUrl(null)}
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

      {!isGeneral && showMembersModal && (
        <BoardTeamRoomMembersModal
          board={board}
          roomId={roomId}
          room={room}
          boardMembers={boardMembers}
          canManageMembers={canManageMembers}
          onClose={() => setShowMembersModal(false)}
          onRoomUpdated={onRoomUpdated}
          onLeftRoom={onLeftRoom}
        />
      )}
    </div>
  );
};

export default BoardChatTab;
