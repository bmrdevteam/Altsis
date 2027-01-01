import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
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
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import BoardChatEditBanner from "./BoardChatEditBanner";
import BoardChatMentionSuggest from "./BoardChatMentionSuggest";
import { TMentionCandidate, useMentionSuggest } from "./useMentionSuggest";
import { mentionsName } from "./boardChatWorkspace";
import { formatDate, formatTime } from "./boardChatFormat";
import { useBoardChatEdit } from "./useBoardChatEdit";
import { TThreadReplyEvent } from "./useBoardChatThreads";
import ws from "./boardChatWorkspace.module.scss";
import th from "./boardChatThread.module.scss";
import { openChatAttachment } from "utils/chatAttachmentLink";

type Props = {
  boardId: string;
  roomId: string;
  parentId: string;
  socket: Socket | null;
  mentionCandidates: TMentionCandidate[];
  onClose: () => void;
  /** 내가 답글을 달았을 때 원글 아래 수 맞추기 */
  onReplied: (parentId: string, count: number, lastAt: string, repliers?: string[]) => void;
  /** 원글로 옮겨 가기 (방 메시지 목록에서 반짝) */
  onJumpToParent?: () => void;
};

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
  const { t } = useTranslation("boards");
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
    const handleCount = (data: { room: string; parentId: string; threadReplyCount: number }) => {
      if (String(data.room) === roomId && String(data.parentId) === parentId) setItems((prev) => prev.map((m, i) => (i === 0 ? { ...m, threadReplyCount: data.threadReplyCount } : m)));
    };
    socket.on("thread_reply", handleReply);
    socket.on("message_deleted", handleDeleted);
    socket.on("thread_count", handleCount);
    return () => {
      socket.off("thread_reply", handleReply);
      socket.off("message_deleted", handleDeleted);
      socket.off("thread_count", handleCount);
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
  const replyCount = replies.filter((m) => !m.isDeleted).length; // 대화방의 「답글 n개」와 같게 센다(#2665)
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
      const { message, threadReplyCount, threadLastReplyAt, threadRepliers } =
        await ThreadAPI.CBoardChatThreadReply({
          params: { boardId, roomId, messageId: parentId },
          data: { content: text },
        });
      setItems((prev) => (prev.some((m) => m._id === message._id) ? prev : [...prev, message]));
      onReplied(parentId, threadReplyCount, threadLastReplyAt, threadRepliers);
      scrollToEnd();
    } catch {
      setInput(text);
      window.alert(t("chat.thread.sendFailed"));
    } finally {
      setIsSending(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    try {
      await BoardChatAPI.DBoardChatMessage({ params: { boardId, roomId, messageId } });
      setItems((prev) => prev.map((m) => (m._id === messageId ? { ...m, isDeleted: true } : m)));
    } catch {
      window.alert(t("chat.deleteFailed"));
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
          src={profileSrc(msg.senderProfile, msg.senderName, msg.sender)}
          alt=""
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = avatarFallback(msg.senderName, msg.sender);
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
              t("chat.deleted")
            ) : (
              <ChatMessageContent
                message={msg}
                tone="other"
                onImageClick={openChatAttachment}
                onFileDownload={(m) => openChatAttachment(m.attachment?.url)}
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

  const mention = useMentionSuggest({
    text: input,
    setText: setInput,
    candidates: mentionCandidates,
    afterPick: () => setFocusNonce((n) => n + 1),
    onSend: handleSend,
    baseKeyDown: edit.keyDownWhileEditing(handleSend),
  });

  return (
    <aside className={th.panel} aria-label={t("chat.thread.title")} data-thread-panel>
      <div className={th.header}>
        <span className={th.title}>{t("chat.thread.title")}</span>
        {onJumpToParent && parent ? (
          <button type="button" className={th.header_btn} onClick={onJumpToParent}>
            {t("chat.thread.toParent")}
          </button>
        ) : null}
        <button type="button" className={th.close} onClick={onClose} aria-label={t("chat.thread.close")} title={t("chat.thread.close")}>
          <Svg type="x" width="16px" height="16px" />
        </button>
      </div>
      <div className={th.list} onClick={() => setActiveId(null)}>
        {isLoading ? <div className={th.status}>{t("chat.thread.loading")}</div> : null}
        {loadError ? <div className={th.status}>{t("chat.thread.loadFailed")}</div> : null}
        {parent ? renderMessage(parent, true) : null}
        {parent ? (
          <div className={th.divider}>
            {replyCount ? t(replyCount === 1 ? "chat.thread.countOne" : "chat.thread.countMany", { n: replyCount }) : t("chat.thread.empty")}
          </div>
        ) : null}
        {replies.map((m) => renderMessage(m, false))}
        <div ref={endRef} />
      </div>
      {parent && !parent.isDeleted ? (
        <div className={`${th.composer} ${ws.composer_wrap}`}>
          <div className={ws.above_input}>
            <BoardChatMentionSuggest list={mention.list} active={mention.active} onPick={mention.pick} />
            {edit.editing && <BoardChatEditBanner onCancel={edit.cancel} />}
          </div>
          <ChatInputBar
            bare
            autoFocus
            value={input}
            onChange={setInput}
            onSend={handleSend}
            onKeyDown={mention.onKeyDown}
            placeholder={edit.editing ? t("chat.editPlaceholder") : t("chat.thread.placeholder")}
            sendDisabled={busy /* 보내는 동안 입력칸은 그대로 둔다: 끄면 커서가 빠졌다(#2588) */ || !input.trim()}
            sendActive={!!input.trim()}
            sendTitle={edit.editing ? t("chat.edit") : t("chat.thread.send")}
            focusNonce={focusNonce}
            voice={parentId}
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
