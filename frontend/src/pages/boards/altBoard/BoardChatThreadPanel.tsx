import { useCallback, useEffect, useRef, useState } from "react";
import { Socket } from "socket.io-client";
import { TChatMessage } from "types/chat";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import useChatThreadAPI from "hooks/useChatThreadAPI";
import ChatMessageContent from "layout/navbar/ChatMessageContent";
import { ChatInputBar, ChatMessageActions, ChatReactionBar, ChatEmojiPicker, chatUiStyle } from "layout/navbar/chatUi";
import { canQuoteOrReact, formatQuotePrefix } from "layout/navbar/chatUi/chatMessageExtras";
import { useChatExtrasSocket, useChatReactionToggle } from "layout/navbar/chatUi/useChatExtras";
import { useBubbleLongPress } from "layout/navbar/chatUi/useBubbleLongPress";
import Svg from "assets/svg/Svg";
import defaultProfilePic from "assets/img/default_profile.png";
import BoardChatEditBanner from "./BoardChatEditBanner";
import BoardChatMentionSuggest, { TMentionCandidate } from "./BoardChatMentionSuggest";
import { activeMentionQuery, insertMention, mentionsName } from "./boardChatWorkspace";
import { formatDate, formatTime } from "./boardChatFormat";
import { useBoardChatEdit } from "./useBoardChatEdit";
import { TThreadReplyEvent } from "./useBoardChatThreads";
import ws from "./boardChatWorkspace.module.scss";
import th from "./boardChatThread.module.scss";

type Props = {
  boardId: string;
  roomId: string;
  parentId: string;
  socket: Socket | null;
  mentionCandidates: TMentionCandidate[];
  onClose: () => void;
  /** 내가 답글을 달았을 때 원글 아래 수 맞추기 */
  onReplied: (parentId: string, count: number, lastAt: string) => void;
  /** 원글로 옮겨 가기 (방 메시지 목록에서 반짝) */
  onJumpToParent?: () => void;
};

/** 원글 아래: "답글 3개 · 오후 3:12" (답글이 없으면 안 보인다) */
export const BoardChatThreadLink = ({
  message,
  onOpen,
}: {
  message: TChatMessage;
  onOpen: () => void;
}) =>
  message.threadReplyCount ? (
    <button type="button" className={th.thread_link} onClick={onOpen}>
      <span aria-hidden>💬</span>
      <span className={th.thread_link_count}>답글 {message.threadReplyCount}개</span>
      {message.threadLastReplyAt ? (
        <span className={th.thread_link_time}>{formatTime(message.threadLastReplyAt)}</span>
      ) : null}
      <span className={th.thread_link_chevron} aria-hidden>›</span>
    </button>
  ) : null;

/** 오른쪽에 겹쳐 여는 스레드: 원글, 답글, 답글 입력칸 */
const BoardChatThreadPanel = ({
  boardId,
  roomId,
  parentId,
  socket,
  mentionCandidates,
  onClose,
  onReplied,
  onJumpToParent,
}: Props) => {
  const { currentUser } = useAuth();
  const { BoardChatAPI } = useAPIv2();
  const ThreadAPI = useChatThreadAPI();
  /** [원글, ...답글] */
  const [items, setItems] = useState<TChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [focusNonce, setFocusNonce] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [emojiPicker, setEmojiPicker] = useState<{ messageId: string; anchor: DOMRect } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const press = useBubbleLongPress(setActiveId);

  const scrollToEnd = () =>
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ block: "end" }));

  useEffect(() => {
    setIsLoading(true);
    setLoadError(false);
    setItems([]);
    setInput("");
    ThreadAPI.RBoardChatThread({ params: { boardId, roomId, messageId: parentId } })
      .then(({ parent, replies }) => {
        setItems([parent, ...replies]);
        scrollToEnd();
      })
      .catch(() => setLoadError(true))
      .finally(() => setIsLoading(false));
  }, [boardId, roomId, parentId]);

  // 다른 사람 답글·지움 (고침·반응은 useChatExtrasSocket)
  useEffect(() => {
    if (!socket) return undefined;
    const handleReply = (data: TThreadReplyEvent) => {
      if (String(data.room) !== roomId || String(data.parentId) !== parentId) return;
      setItems((prev) =>
        prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]
      );
      scrollToEnd();
    };
    const handleDeleted = (data: { room: string; messageId: string }) => {
      if (String(data.room) !== roomId) return;
      setItems((prev) =>
        prev.map((m) => (m._id === String(data.messageId) ? { ...m, isDeleted: true } : m))
      );
    };
    socket.on("thread_reply", handleReply);
    socket.on("message_deleted", handleDeleted);
    return () => {
      socket.off("thread_reply", handleReply);
      socket.off("message_deleted", handleDeleted);
    };
  }, [socket, roomId, parentId]);

  useChatExtrasSocket({ socket, roomId, setMessages: setItems });

  const edit = useBoardChatEdit({
    boardId,
    roomId,
    input,
    setInput,
    setMessages: setItems,
    focusInput: () => setFocusNonce((n) => n + 1),
  });

  const requestToggle = useCallback(
    (messageId: string, emoji: string) =>
      BoardChatAPI.UBoardChatMessageReaction({
        params: { boardId, roomId, messageId },
        data: { emoji },
      }),
    [BoardChatAPI, boardId, roomId]
  );
  const toggleReaction = useChatReactionToggle({
    currentUser: currentUser
      ? { _id: currentUser._id, userId: currentUser.userId, userName: currentUser.userName }
      : undefined,
    setMessages: setItems,
    requestToggle,
  });

  const parent = items[0];
  const replies = items.slice(1);
  const busy = isSending || edit.isSaving;

  const handleSend = async () => {
    if (busy || !parent) return;
    if (edit.editing) {
      await edit.submit();
      return;
    }
    const text = input.trim();
    if (!text) return;
    setIsSending(true);
    setInput("");
    try {
      const { message, threadReplyCount, threadLastReplyAt } =
        await ThreadAPI.CBoardChatThreadReply({
          params: { boardId, roomId, messageId: parentId },
          data: { content: text },
        });
      setItems((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
      onReplied(parentId, threadReplyCount, threadLastReplyAt);
      scrollToEnd();
    } catch {
      setInput(text);
      window.alert("답글을 보내지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await BoardChatAPI.DBoardChatMessage({ params: { boardId, roomId, messageId } });
      setItems((prev) => prev.map((m) => (m._id === messageId ? { ...m, isDeleted: true } : m)));
    } catch {
      window.alert("메시지 삭제에 실패했습니다.");
    }
  };

  const renderMessage = (msg: TChatMessage, isParent: boolean) => {
    const isMine = msg.sender === currentUser?._id;
    const canAct = canQuoteOrReact(msg) || (isMine && !msg.isDeleted);
    return (
      <div
        key={msg._id}
        className={`${th.item} ${chatUiStyle.messageExtras} ${isParent ? th.item_parent : ""} ${
          activeId === msg._id ? `${th.item_active} ${chatUiStyle.actionsVisible}` : ""
        } ${!isMine && !msg.isDeleted && mentionsName(msg.content, currentUser?.userName) ? ws.mentioned_me : ""}`}
        onPointerDown={() => canAct && press.onPointerDown(msg._id)}
        onPointerUp={press.onPointerUp}
        onPointerLeave={press.onPointerUp}
        onClick={(e) => {
          e.stopPropagation();
          if (canAct) press.onTap(msg._id);
        }}
      >
        <img
          className={th.avatar}
          src={msg.senderProfile || defaultProfilePic}
          alt=""
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = defaultProfilePic;
          }}
        />
        <div className={th.body}>
          <div className={th.meta}>
            <span className={th.name}>{msg.senderName}</span>
            <span className={th.time}>
              {isParent ? `${formatDate(msg.createdAt)} ` : ""}
              {formatTime(msg.createdAt)}
            </span>
          </div>
          <div className={`${th.text} ${msg.isDeleted ? th.deleted : ""}`}>
            {msg.isDeleted ? (
              "삭제된 메시지입니다"
            ) : (
              <ChatMessageContent
                message={msg}
                tone="other"
                onImageClick={(url) => window.open(url, "_blank")}
                onFileDownload={(m) => m.attachment?.url && window.open(m.attachment.url, "_blank")}
              />
            )}
          </div>
          <ChatReactionBar
            reactions={msg.reactions}
            currentUserId={currentUser?._id}
            disabled={!canQuoteOrReact(msg)}
            onToggle={(emoji) => toggleReaction(msg, emoji)}
            onAdd={(anchor) => setEmojiPicker({ messageId: msg._id, anchor })}
          />
        </div>
        {canAct ? (
          <ChatMessageActions
            isOwn={isMine}
            onReply={() => {
              const prefix = formatQuotePrefix(msg.senderName, msg, msg.createdAt);
              setInput((prev) => (prev.startsWith(prefix) ? prev : prefix + prev));
              setFocusNonce((n) => n + 1);
            }}
            onPresetEmoji={(emoji) => toggleReaction(msg, emoji)}
            onOpenPicker={(anchor) => setEmojiPicker({ messageId: msg._id, anchor })}
            onDelete={!isParent && isMine && !msg.isDeleted ? () => handleDelete(msg._id) : undefined}
            onEdit={
              isMine && !msg.isDeleted && msg.messageType === "text"
                ? () => {
                    setActiveId(null);
                    edit.start(msg);
                  }
                : undefined
            }
          />
        ) : null}
      </div>
    );
  };

  const mentionQuery = activeMentionQuery(input);

  return (
    <aside className={th.panel} aria-label="스레드" data-thread-panel>
      <div className={th.header}>
        <span className={th.title}>스레드</span>
        {onJumpToParent && parent ? (
          <button type="button" className={th.header_btn} onClick={onJumpToParent}>
            원글 보기
          </button>
        ) : null}
        <button type="button" className={th.close} onClick={onClose} aria-label="스레드 닫기" title="스레드 닫기">
          <Svg type="x" width="16px" height="16px" />
        </button>
      </div>
      <div className={th.list} onClick={() => setActiveId(null)}>
        {isLoading ? <div className={th.status}>스레드를 불러오는 중...</div> : null}
        {loadError ? <div className={th.status}>스레드를 불러오지 못했어요.</div> : null}
        {parent ? renderMessage(parent, true) : null}
        {parent ? (
          <div className={th.divider}>
            {replies.length ? `답글 ${replies.length}개` : "아직 답글이 없어요. 첫 답글을 남겨 보세요."}
          </div>
        ) : null}
        {replies.map((m) => renderMessage(m, false))}
        <div ref={endRef} />
      </div>
      {parent && !parent.isDeleted ? (
        <div className={`${th.composer} ${ws.composer_wrap}`}>
          {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
          {mentionQuery !== null && (
            <BoardChatMentionSuggest
              query={mentionQuery}
              candidates={mentionCandidates}
              onPick={(c) => {
                setInput((prev) => insertMention(prev, c.userName));
                setFocusNonce((n) => n + 1);
              }}
            />
          )}
          <ChatInputBar
            bare
            autoFocus
            value={input}
            onChange={setInput}
            onSend={handleSend}
            onKeyDown={edit.keyDownWhileEditing(handleSend)}
            placeholder={edit.editing ? "고친 메시지를 입력하세요" : "스레드에 답글 달기..."}
            disabled={busy}
            sendDisabled={busy || !input.trim()}
            sendActive={!!input.trim()}
            sendTitle={edit.editing ? "수정" : "답글 보내기"}
            focusNonce={focusNonce}
          />
        </div>
      ) : null}
      {emojiPicker && (
        <ChatEmojiPicker
          anchor={emojiPicker.anchor}
          onClose={() => setEmojiPicker(null)}
          onSelect={(emoji) => {
            const msg = items.find((m) => m._id === emojiPicker.messageId);
            if (msg) toggleReaction(msg, emoji);
          }}
        />
      )}
    </aside>
  );
};

export default BoardChatThreadPanel;
