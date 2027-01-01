import { useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { chatAlterLabel } from "./boardAlterContext";
import { useBoardChatDraft } from "./useBoardChatDraft";
import { Socket } from "socket.io-client";
import { TBoard } from "types/board";
import { TChatMessage, TChatRoom, TChatParticipant } from "types/chat";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2 from "hooks/useAPIv2";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import { buildBoardChatSnapshot } from "utils/alterChatSnapshot";
import { requestChatRoomsReload } from "utils/chatRoomsReload";
import ImageLightbox from "layout/navbar/ImageLightbox";
import { ChatInputBar, ChatEmojiPicker, chatUiStyle } from "layout/navbar/chatUi";
import { formatQuotePrefix, applyParticipantReadAt } from "layout/navbar/chatUi/chatMessageExtras";
import {
  useChatExtrasSocket,
  useChatReactionToggle,
} from "layout/navbar/chatUi/useChatExtras";
import Svg from "assets/svg/Svg";
import DriveAttach from "components/drive/attach/DriveAttach";
import style from "./boardChat.module.scss";
import BoardTeamRoomMembersModal from "./BoardTeamRoomMembersModal";
import { mergeMessages } from "./boardChatFormat";
import { markChatRoomOpen } from "utils/activeChatRoom";
import { useResumeRefresh } from "utils/resumeRefresh";
import { useSocketReconnect } from "layout/navbar/chatUi/useSocketReconnect";
import BoardChatSearchPanel from "./BoardChatSearchPanel";
import BoardChatMentionSuggest from "./BoardChatMentionSuggest";
import { TMentionCandidate, useMentionSuggest } from "./useMentionSuggest";
import { useBoardChatScroll } from "./useBoardChatScroll";
import { firstUnreadMessageId } from "./boardChatWorkspace";
import ws from "./boardChatWorkspace.module.scss";
import BoardChatNoticeBar from "./BoardChatNoticeBar";
import BoardChatEditBanner from "./BoardChatEditBanner";
import BoardChatMuteButton from "./BoardChatMuteButton";
import { useBoardChatEdit } from "./useBoardChatEdit";
import { useBoardChatNotice } from "./useBoardChatNotice";
import { useBoardChatFileAttach } from "./useBoardChatFileAttach";
import BoardChatFilePreview from "./BoardChatFilePreview";
import BoardChatThreadPanel from "./BoardChatThreadPanel";
import { useBoardChatThreads } from "./useBoardChatThreads";
import { useBubbleLongPress } from "layout/navbar/chatUi/useBubbleLongPress";
import BoardChatMessageRow, { TBoardChatRowActions } from "./BoardChatMessageRow";
import { openChatAttachment } from "utils/chatAttachmentLink";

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
  const { t } = useTranslation("boards");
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
  // 휴대폰: 탭이 아니라 길게 누르기로 메시지 메뉴(아래 시트)를 연다
  const press = useBubbleLongPress(setActiveDeleteId, { tapToggles: false });

  // Scroll
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesAreaRef = useRef<HTMLDivElement>(null);

  useRegisterAlterSnapshot({
    pageType: "board-chat",
    label: chatAlterLabel(board.name, roomName),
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
  const notice = useBoardChatNotice({ boardId: board._id, roomId, room, socket, onRoomUpdated });
  const attach = useBoardChatFileAttach({ boardId: board._id, roomId, setMessages });
  const threads = useBoardChatThreads({ roomId, socket, setMessages });
  const edit = useBoardChatEdit({
    boardId: board._id, roomId, input: newMessage, setInput: setNewMessage, setMessages, messages,
    onNoticeChange: notice.setNotice, focusInput: () => setInputFocusNonce((n) => n + 1),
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

  const draft = useBoardChatDraft(roomId, newMessage, !!edit.editing); // 방마다 쓰던 글(#2584)
  // Load messages for selected room
  useEffect(() => {
    if (!board._id || !roomId) return;

    setIsLoading(true);
    setMessages([]);
    setNewMessage(draft.restore()); // 이 방에서 쓰던 글을 잇는다(#2584)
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
    onRoomRead: (userId, lastReadAt, user) => {
      setReadParticipants((prev) =>
        applyParticipantReadAt(prev, userId, lastReadAt, user)
      );
    },
  });

  const handleReply = (message: TChatMessage) => {
    if (edit.editing) edit.cancel(); // 고치는 중이면 고치기를 먼저 끝낸다: 답장이 원래 메시지를 바꾸지 않게(#2585)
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
    found: Pick<TChatMessage, "_id" | "createdAt" | "threadParent">
  ): Promise<boolean> => {
    const parentId = found.threadParent; // 찾은 것이 스레드 답글이면 그 글로 가서 스레드를 연다(#2588)
    if (parentId) return handleJumpToMessage({ _id: parentId, createdAt: messages.find((m) => m._id === parentId)?.createdAt || found.createdAt }).finally(() => threads.open(parentId));
    const target = found;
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

  const mentionPool: TMentionCandidate[] = isGeneral ? boardMembers : room?.participants || [];
  const mentionCandidates = mentionPool.filter((m) => m.user !== currentUser?._id);

  // Send message
  const busy = isSending || attach.isUploading || edit.isSaving;
  const handleSend = async () => {
    if (busy) return;

    if (attach.pendingFile) {
      await attach.upload();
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
      window.alert(t("chat.deleteFailed"));
    }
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

  const mention = useMentionSuggest({
    text: newMessage,
    setText: setNewMessage,
    candidates: mentionCandidates,
    afterPick: () => setInputFocusNonce((n) => n + 1),
    onSend: handleSend,
    baseKeyDown: edit.keyDownWhileEditing(handleSend),
  });

  // File download
  const handleFileDownload = (message: TChatMessage) => openChatAttachment(message.attachment?.url);

  const participants: TChatParticipant[] = room?.participants || [];

  const rowActions: TBoardChatRowActions = {
    onReply: handleReply,
    onToggleReaction: handleToggleReaction,
    onOpenPicker: (messageId, anchor) => setEmojiPicker({ messageId, anchor }),
    onDelete: handleDeleteMessage,
    onEdit: edit.start,
    onOpenThread: threads.open,
    onPinNotice: canManageMembers ? notice.pin : undefined, pinnedId: notice.notice?.message, // 이미 공지인 메시지엔 「공지로 올리기」를 내지 않음(#2665)
    onImageClick: setLightboxUrl,
    onFileDownload: handleFileDownload,
  };

  if (isLoading) {
    return (
      <div className={style.container} style={{ height: "100%", minHeight: 0, border: "none", borderRadius: 0 }}>
        <div className={style.loading}>{t("chat.loading")}</div>
      </div>
    );
  }

  return (
    <div
      className={style.container}
      {...attach.dropProps}
      data-thread-open={threads.openId ? "true" : undefined}
      style={{ position: "relative", height: "100%", minHeight: 0, border: "none", borderRadius: 0 }}
    >
      <div className={style.room_header}>
        <span className={style.room_header_title}>
          {roomName}
          {!isGeneral && (
            <span className={style.room_private_badge}>{t("chat.private")}</span>
          )}
          {compact && isGeneral && boardMembers.length > 0 && (
            <span className={style.room_member_count}>
              {t("chat.memberCount", { n: boardMembers.length })}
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
              {t("chat.memberCount", { n: participants.length })}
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
            aria-label={t("chat.searchRoom")}
            title={t("chat.searchRoom")}
          >
            <Svg type="search" width="18px" height="18px" />
          </button>
          {headerActions}
          {onOpenNav && (
            <button
              type="button"
              className={style.nav_btn}
              onClick={onOpenNav}
              aria-label={t("chat.list")}
              title={t("chat.list")}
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
              if (!found) window.alert(t("chat.noticeNotFound"));
            });
          }}
          onUnpin={notice.unpin}
        />
      )}

      {showSearch && (
        <BoardChatSearchPanel
          boardId={board._id}
          roomId={roomId}
          messages={messages}
          onJump={handleJumpToMessage}
          onClose={() => setShowSearch(false)}
        />
      )}

      {attach.isDragging && (
        <div className={style.drag_overlay}>
          <span>{t("chat.dropHere")}</span>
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
            {t("chat.first")}
          </div>
        ) : (
          messages.map((msg, idx) => (
            <BoardChatMessageRow
              key={msg._id}
              msg={msg}
              prevMsg={messages[idx - 1]}
              nextMsg={messages[idx + 1]}
              currentUserId={currentUser?._id}
              currentUserName={currentUser?.userName}
              compact={compact}
              readParticipants={readParticipants}
              isFirstUnread={msg._id === firstUnreadId}
              active={activeDeleteId === msg._id}
              setActive={setActiveDeleteId}
              press={press}
              actions={rowActions}
            />
          ))
        )}
        <div ref={messagesEndRef} />
      </div>
      {newBelow > 0 && (
        <button type="button" className={ws.new_below_btn} onClick={jumpToLatest}>
          {t(newBelow === 1 ? "chat.newBelowOne" : "chat.newBelowMany", { n: newBelow })}
        </button>
      )}
      </div>

      {/* Typing indicator */}
      {typingUsers.length > 0 && (
        <div className={style.typing_indicator}>
          {t("chat.typing", { names: typingUsers.map((u) => u.userName).join(", ") })}
        </div>
      )}

      {attach.pendingFile && (
        <BoardChatFilePreview
          file={attach.pendingFile}
          busy={attach.isUploading}
          onCancel={attach.clear}
          onSend={handleSend}
        />
      )}

      {/* Input */}
      <div className={`${style.input_area} ${ws.composer_wrap}`}>
        <div className={ws.above_input}>
          <BoardChatMentionSuggest list={mention.list} active={mention.active} onPick={mention.pick} />
          {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
        </div>
        <input
          ref={attach.fileInputRef}
          type="file"
          accept="image/*,.pdf,.hwp,.hwpx,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.zip,.txt,.csv,.json,.md"
          style={{ display: "none" }}
          onChange={attach.onFileSelect}
        />
        <ChatInputBar
          bare
          autoFocus="idle"
          value={newMessage}
          onChange={handleInputChange}
          onSend={handleSend}
          onPaste={attach.onPaste}
          onKeyDown={mention.onKeyDown}
          placeholder={edit.editing ? t("chat.editPlaceholder") : t("chat.placeholder")}
          sendDisabled={busy /* 보내는 동안 입력칸은 그대로 둔다: 끄면 커서가 빠졌다(#2588) */ || (!newMessage.trim() && !attach.pendingFile)}
          sendActive={!!(newMessage.trim() || attach.pendingFile)}
          sendTitle={edit.editing ? t("chat.edit") : t("chat.send")}
          focusNonce={inputFocusNonce}
          voice={roomId || ""}
          leftSlot={
            <>
              <button
                type="button"
                className={chatUiStyle.slotBtn}
                onClick={() => attach.fileInputRef.current?.click()}
                title={t("chat.attach")}
              >
                <Svg type="paperclip" width="20px" height="20px" />
              </button>
              <DriveAttach iconOnly className={chatUiStyle.slotBtn} boardId={board._id} max={1} onFiles={([file]) => attach.pick(file)} />
            </>
          }
        />
        <div className={style.enter_hint} aria-hidden>{t("chat.enterHint")}</div>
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

      {threads.openId && (
        <BoardChatThreadPanel
          boardId={board._id}
          roomId={roomId}
          parentId={threads.openId}
          socket={socket}
          mentionCandidates={mentionCandidates}
          onClose={threads.close}
          onReplied={threads.onReplied}
          onJumpToParent={() => threads.openId && flashMessage(threads.openId)}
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
