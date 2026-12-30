import { useState, useEffect, useRef, useCallback } from "react";
import { formatDateWith, formatTimeWith } from "i18n/format";
import { sameScreenDay } from "i18n/schoolTime";
import { useTranslation } from "react-i18next";
import { IMAGE_MESSAGE_CONTENT } from "./boardChatFormat";
import { Socket } from "socket.io-client";
import { TChatRoom, TChatMessage } from "types/chat";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import ChatMessageContent from "layout/navbar/ChatMessageContent";
import ImageLightbox from "layout/navbar/ImageLightbox";
import { ChatInputBar, ChatMessageActions, ChatReactionBar, ChatEmojiPicker, chatUiStyle } from "layout/navbar/chatUi";
import {
  canQuoteOrReact,
  countUnreadForMessage,
  formatQuotePrefix,
} from "layout/navbar/chatUi/chatMessageExtras";
import {
  patchParticipantsReadAt,
  useChatExtrasSocket,
  useChatReactionToggle,
} from "layout/navbar/chatUi/useChatExtras";
import Svg from "assets/svg/Svg";
import DriveAttach from "components/drive/attach/DriveAttach";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import style from "./boardChat.module.scss";
import ChatSenderLine from "./ChatSenderLine";
import BoardChatEditBanner from "./BoardChatEditBanner";
import ws from "./boardChatWorkspace.module.scss";
import { useBubbleLongPress } from "layout/navbar/chatUi/useBubbleLongPress";
import { useDirectChatEdit } from "layout/navbar/chatUi/useDirectChatEdit";
import { openChatAttachment } from "utils/chatAttachmentLink";

type Partner = {
  user: string;
  userId: string;
  userName: string;
};

type Props = {
  roomId: string | null;
  partner: Partner;
  partnerName: string;
  socket: Socket | null;
  onBack: () => void;
  onOpenNav?: () => void;
  onRoomCreated: (roomId: string) => void;
};

const BoardDMPanel = ({
  roomId,
  partner,
  partnerName,
  socket,
  onBack,
  onOpenNav,
  onRoomCreated,
}: Props) => {
  const { t } = useTranslation("boards");
  const { currentUser } = useAuth();
  const { ChatAPI } = useAPIv2();

  const [room, setRoom] = useState<TChatRoom | null>(null);
  const [messages, setMessages] = useState<TChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [hasMore, setHasMore] = useState(true);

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
  const press = useBubbleLongPress(setActiveDeleteId);
  const edit = useDirectChatEdit(room?._id, newMessage, setNewMessage, setMessages, () =>
    setInputFocusNonce((n) => n + 1)
  );

  // Scroll
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesAreaRef = useRef<HTMLDivElement>(null);
  const isInitialLoadRef = useRef(true);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = "smooth") => {
      messagesEndRef.current?.scrollIntoView({ behavior });
    },
    []
  );

  // Load room + messages (only when roomId exists)
  useEffect(() => {
    if (!roomId) {
      setIsLoading(false);
      setRoom(null);
      setMessages([]);
      return;
    }

    setIsLoading(true);
    setMessages([]);
    isInitialLoadRef.current = true;

    ChatAPI.RChatRoom({ params: { roomId } })
      .then(({ room: loadedRoom }) => {
        setRoom(loadedRoom);
        return ChatAPI.RChatMessages({
          params: { roomId },
          query: { limit: 50 },
        });
      })
      .then(({ messages: loadedMessages }) => {
        setMessages(loadedMessages);
        setHasMore(loadedMessages.length >= 50);
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });
  }, [roomId]);

  // Join/leave socket room
  useEffect(() => {
    if (!socket || !room) return;
    socket.emit("join_room", { roomId: room._id });
    return () => {
      socket.emit("leave_room", { roomId: room._id });
    };
  }, [socket, room?._id]);

  // Socket events
  useEffect(() => {
    if (!socket || !room) return;

    const handleNewMessage = (data: {
      room: string;
      message: TChatMessage;
    }) => {
      if (data.room === room._id) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === data.message._id)) return prev;
          return [...prev, data.message];
        });
        ChatAPI.UChatRoomRead({ params: { roomId: room._id } }).catch(
          () => {}
        );
      }
    };

    const handleTyping = (data: {
      roomId: string;
      userId: string;
      userName: string;
      isTyping: boolean;
    }) => {
      if (data.roomId !== room._id) return;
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
      if (data.room === room._id) {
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
  }, [socket, room?._id, currentUser?.userId]);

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

  useChatExtrasSocket({
    socket,
    roomId: room?._id,
    setMessages,
    onRoomRead: (userId, lastReadAt) => {
      patchParticipantsReadAt(setRoom, userId, lastReadAt);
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

  // Scroll on new messages
  useEffect(() => {
    if (messages.length === 0) return;
    if (isInitialLoadRef.current) {
      scrollToBottom("instant" as ScrollBehavior);
      isInitialLoadRef.current = false;
    } else {
      scrollToBottom();
    }
  }, [messages.length, scrollToBottom]);

  // Mark as read (only when room exists)
  useEffect(() => {
    if (room?._id) {
      ChatAPI.UChatRoomRead({ params: { roomId: room._id } }).catch(() => {});
    }
  }, [room?._id]);

  // Load older messages
  const loadMoreMessages = async () => {
    if (!hasMore || messages.length === 0 || !roomId) return;
    const area = messagesAreaRef.current;
    const prevScrollHeight = area?.scrollHeight || 0;

    const { messages: olderMessages } = await ChatAPI.RChatMessages({
      params: { roomId },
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

  const handleScroll = () => {
    const area = messagesAreaRef.current;
    if (area && area.scrollTop === 0 && hasMore) {
      loadMoreMessages();
    }
  };

  // Ensure room exists (create on first message if needed)
  const ensureRoom = async (): Promise<TChatRoom | null> => {
    if (room) return room;

    try {
      const { room: newRoom } = await ChatAPI.CChatRoom({
        data: {
          type: "direct",
          participants: [
            {
              user: partner.user,
              userId: partner.userId,
              userName: partner.userName,
            },
          ],
        },
      });
      setRoom(newRoom);
      onRoomCreated(newRoom._id);
      return newRoom;
    } catch {
      return null;
    }
  };

  // Send message
  const busy = isSending || edit.isSaving;
  const handleSend = async () => {
    if (busy) return;
    // 메시지 고치는 중이면 보내지 않고 고친다
    if (edit.editing) {
      await edit.submit();
      return;
    }

    if (pendingFile) {
      setIsSending(true);
      try {
        const activeRoom = await ensureRoom();
        if (!activeRoom) {
          setIsSending(false);
          return;
        }
        const formData = new FormData();
        formData.append("file", pendingFile);
        const { attachment } = await ChatAPI.CChatFileUpload({
          params: { roomId: activeRoom._id },
          data: formData,
        });
        const isImage = pendingFile.type.startsWith("image/");
        const { message } = await ChatAPI.CChatMessage({
          params: { roomId: activeRoom._id },
          data: {
            content: isImage ? IMAGE_MESSAGE_CONTENT : pendingFile.name,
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

    const text = newMessage.trim();
    if (!text) return;

    setIsSending(true);
    setNewMessage("");

    try {
      const activeRoom = await ensureRoom();
      if (!activeRoom) {
        setNewMessage(text);
        setIsSending(false);
        return;
      }
      const { message } = await ChatAPI.CChatMessage({
        params: { roomId: activeRoom._id },
        data: { content: text },
      });
      setMessages((prev) => [...prev, message]);
    } catch {
      setNewMessage(text);
    }

    setIsSending(false);

    if (socket && room) {
      socket.emit("typing", {
        roomId: room._id,
        userId: currentUser?.userId,
        userName: currentUser?.userName,
        isTyping: false,
      });
    }
  };

  // Delete message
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
      setActiveDeleteId(null);
    } catch {
      window.alert(t("chat.deleteFailed"));
    }
  };

  // Typing
  const lastTypingRef = useRef(0);
  const handleInputChange = (value: string) => {
    setNewMessage(value);
    if (socket && room && Date.now() - lastTypingRef.current > 2000) {
      socket.emit("typing", {
        roomId: room._id,
        userId: currentUser?.userId,
        userName: currentUser?.userName,
        isTyping: true,
      });
      lastTypingRef.current = Date.now();
    }
  };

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

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setPendingFile(file);
    e.target.value = "";
  };

  const handleFileDownload = (message: TChatMessage) => openChatAttachment(message.attachment?.url);

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  // Helpers
  const formatTime = (dateStr: string) => {
    return formatTimeWith(dateStr, {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const formatDate = (dateStr: string) => {
    return formatDateWith(dateStr, {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
    });
  };

  const isSameDay = sameScreenDay;

  const isGroupStart = (msg: TChatMessage, prevMsg?: TChatMessage) => {
    if (!prevMsg) return true;
    if (prevMsg.sender !== msg.sender) return true;
    if (prevMsg.messageType === "system") return true;
    const diff =
      new Date(msg.createdAt).getTime() -
      new Date(prevMsg.createdAt).getTime();
    return diff > 2 * 60 * 1000;
  };

  const containerStyle: React.CSSProperties = {
    position: "relative",
    height: "100%",
    minHeight: 0,
    border: "none",
    borderRadius: 0,
  };

  if (isLoading) {
    return (
      <div className={style.container} style={containerStyle}>
        <div className={style.loading}>{t("chat.dmLoading")}</div>
      </div>
    );
  }

  return (
    <div
      className={style.container}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={containerStyle}
    >
      {isDragging && (
        <div className={style.drag_overlay}>
          <span>{t("chat.dropHere")}</span>
        </div>
      )}

      {/* Header */}
      <div className={style.dm_header}>
        <button
          type="button"
          className={style.dm_back_btn}
          onClick={onBack}
          aria-label={t("chat.toGroup")}
          title={t("chat.toGroup")}
        >
          ←
        </button>
        <span className={style.dm_partner_name}>{partnerName}</span>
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

      {/* Messages */}
      <div
        className={style.messages_area}
        ref={messagesAreaRef}
        onScroll={handleScroll}
        onClick={() => setActiveDeleteId(null)}
      >
        {messages.length === 0 ? (
          <div className={style.empty_state}>
            {t("chat.dmStart", { name: partnerName })}
          </div>
        ) : (
          messages.map((msg, idx) => {
            const prevMsg = messages[idx - 1];
            const showDate =
              !prevMsg || !isSameDay(prevMsg.createdAt, msg.createdAt);
            const groupStart = isGroupStart(msg, prevMsg);
            const isMine = msg.sender === currentUser?._id;

            return (
              <div key={msg._id}>
                {showDate && (
                  <div className={style.date_divider}>
                    <span>{formatDate(msg.createdAt)}</span>
                  </div>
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
                            src={profileSrc(msg.senderProfile, msg.senderName, msg.sender)}
                            alt=""
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = avatarFallback(msg.senderName, msg.sender);
                            }}
                          />
                        </div>
                      ) : (
                        <div className={style.avatar_space} />
                      ))}
                    <div className={style.message_content}>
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
                              press.onPointerDown(msg._id);
                            }
                          }}
                          onPointerUp={press.onPointerUp}
                          onPointerLeave={press.onPointerUp}
                          onPointerCancel={press.onPointerUp}
                          onClick={() => {
                            if (canQuoteOrReact(msg) || (isMine && !msg.isDeleted)) {
                              press.onTap(msg._id);
                            }
                          }}
                        >
                          {msg.isDeleted ? (
                            <span className={style.deleted_text}>
                              {t("chat.deleted")}
                            </span>
                          ) : (
                            <ChatMessageContent
                              message={msg}
                              onImageClick={(url) => setLightboxUrl(url)}
                              onFileDownload={handleFileDownload}
                              inBubble
                              tone={isMine ? "own" : "other"}
                            />
                          )}
                        </div>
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
                      {groupStart ||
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
                            />
                          ) : null}
                          {groupStart ? (
                            <div className={style.message_time_meta}>
                              {isMine && room ? (
                                countUnreadForMessage(msg, room.participants) >
                                0 ? (
                                  <span className={chatUiStyle.unreadCount}>
                                    {countUnreadForMessage(
                                      msg,
                                      room.participants
                                    )}
                                  </span>
                                ) : null
                              ) : null}
                              <div className={style.message_time}>
                                {formatTime(msg.createdAt)}
                              </div>
                            </div>
                          ) : null}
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

      {/* Typing indicator */}
      {typingUsers.length > 0 && (
        <div className={style.typing_indicator}>
          {t("chat.typing", { names: typingUsers.map((u) => u.userName).join(", ") })}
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
              {t("chat.cancel")}
            </button>
            <button
              className={style.preview_send_btn}
              onClick={handleSend}
              disabled={isSending}
            >
              {isSending ? t("chat.uploading") : t("chat.send")}
            </button>
          </div>
        </div>
      )}

      {/* Input */}
      <div className={`${style.input_area} ${ws.composer_wrap}`}>
        {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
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
          onKeyDown={edit.keyDownWhileEditing(handleSend)}
          placeholder={edit.editing ? t("chat.editPlaceholder") : t("chat.dmPlaceholder", { name: partnerName })}
          disabled={busy}
          sendDisabled={busy || (!newMessage.trim() && !pendingFile)}
          sendActive={!!(newMessage.trim() || pendingFile)}
          sendTitle={edit.editing ? t("chat.edit") : t("chat.send")}
          focusNonce={inputFocusNonce}
          leftSlot={
            <>
              <button
                type="button"
                className={chatUiStyle.slotBtn}
                onClick={() => fileInputRef.current?.click()}
                title={t("chat.attach")}
              >
                <Svg type="paperclip" width="20px" height="20px" />
              </button>
              <DriveAttach iconOnly className={chatUiStyle.slotBtn} max={1} onFiles={([file]) => setPendingFile(file)} />
            </>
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
    </div>
  );
};

export default BoardDMPanel;
