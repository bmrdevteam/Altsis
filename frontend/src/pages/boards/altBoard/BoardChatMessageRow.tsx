import i18n from "i18n";
import { TChatMessage, TChatParticipant } from "types/chat";
import ChatMessageContent from "layout/navbar/ChatMessageContent";
import {
  ChatMessageActions,
  ChatReactionBar,
  chatUiStyle,
} from "layout/navbar/chatUi";
import {
  canQuoteOrReact,
  countUnreadForMessage,
} from "layout/navbar/chatUi/chatMessageExtras";
import { useBubbleLongPress } from "layout/navbar/chatUi/useBubbleLongPress";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import style from "./boardChat.module.scss";
import ws from "./boardChatWorkspace.module.scss";
import ChatSenderLine from "./ChatSenderLine";
import { BoardChatThreadLink } from "./BoardChatThreadLink";
import {
  formatDate,
  formatTime,
  isGroupStart,
  isSameDay,
} from "./boardChatFormat";
import { boardChatMessageDomId, mentionNameAt, mentionsName } from "./boardChatWorkspace";

/** 메시지 한 줄에서 쓰는 동작. BoardChatTab과 메시지 창(RoomConversation)이 한 번 만들어 모든 줄에 넘긴다. */
export type TBoardChatRowActions = {
  onReply: (msg: TChatMessage) => void;
  onToggleReaction: (msg: TChatMessage, emoji: string) => void;
  onOpenPicker: (messageId: string, anchor: DOMRect) => void;
  onDelete: (messageId: string) => void;
  onEdit: (msg: TChatMessage) => void;
  /** 스레드가 없는 방(1:1·그룹)이면 뺀다 */
  onOpenThread?: (messageId: string) => void;
  /** 관리자만: 방 공지로 올리기 */
  onPinNotice?: (msg: TChatMessage) => void;
  /** 지금 방 공지인 메시지 id */
  pinnedId?: string;
  onImageClick: (url: string) => void;
  onFileDownload: (msg: TChatMessage) => void;
};

type Props = {
  msg: TChatMessage;
  prevMsg?: TChatMessage;
  nextMsg?: TChatMessage;
  currentUserId?: string;
  currentUserName?: string;
  /** 새 디자인 스타일: 시간을 묶음 마지막 말풍선 옆에 둔다 */
  compact: boolean;
  readParticipants: TChatParticipant[];
  isFirstUnread: boolean;
  /** 길게 눌렀거나 메뉴를 연 메시지 */
  active: boolean;
  setActive: (id: string | null) => void;
  press: ReturnType<typeof useBubbleLongPress>;
  actions: TBoardChatRowActions;
};

const copyText = (text: string) => {
  navigator.clipboard
    ?.writeText(text)
    .catch(() => window.alert(i18n.t("boards:chat.copyFailed")));
};

/**
 * 채팅 메시지 한 줄(시안 A). 보드 채팅과 메시지 창의 1:1·그룹이 함께 쓴다.
 * 남의 글은 왼쪽 사진 칸 뒤에 이름·시간과 말풍선, 리액션·답글 칩은 말풍선 바로 밑에 붙인다.
 * 메시지 메뉴는 마우스를 올리면 말풍선 위 작은 막대로, 휴대폰에서는 길게 누르면 아래 메뉴로 연다.
 */
const BoardChatMessageRow = ({
  msg,
  prevMsg,
  nextMsg,
  currentUserId,
  currentUserName,
  compact,
  readParticipants,
  isFirstUnread,
  active,
  setActive,
  press,
  actions,
}: Props) => {
  const showDate = !prevMsg || !isSameDay(prevMsg.createdAt, msg.createdAt);
  const groupStart = isGroupStart(msg, prevMsg);
  const isMine = msg.sender === currentUserId;
  const groupEnd =
    !nextMsg ||
    nextMsg.messageType === "system" ||
    !isSameDay(msg.createdAt, nextMsg.createdAt) ||
    isGroupStart(nextMsg, msg);
  const timeHere = compact ? groupEnd : groupStart;
  const canReact = canQuoteOrReact(msg);
  const canAct = canReact || (isMine && !msg.isDeleted);
  // 안 읽은 수는 묶음의 마지막 글에 보이고, 묶음 안에서 수가 달라지는 글에도 보인다.
  const unread = isMine ? countUnreadForMessage(msg, readParticipants) : 0;
  const showUnread =
    unread > 0 && (groupEnd || unread !== countUnreadForMessage(nextMsg, readParticipants));
  const mentioned =
    !isMine && !msg.isDeleted && mentionsName(msg.content, currentUserName);
  const media =
    !msg.isDeleted &&
    (msg.messageType === "file" || msg.messageType === "image");

  const edited = !!msg.isEdited && !msg.isDeleted;
  // 시안 A: "수정됨 · 시간"을 말풍선 옆에. 고친 글은 묶음 중간이어도 "수정됨"을 보인다.
  const timeMeta =
    timeHere || edited || showUnread ? (
      <div className={style.message_time_meta}>
        {showUnread ? (
          <span className={chatUiStyle.unreadCount}>{unread}</span>
        ) : null}
        {edited ? <span className={style.edited_label}>{i18n.t("boards:chat.edited")}</span> : null}
        {timeHere ? (
          <div className={`${style.message_time} ${style.time_value}`}>
            {edited ? "· " : ""}
            {formatTime(msg.createdAt)}
          </div>
        ) : null}
      </div>
    ) : null;
  const memberNames = readParticipants.map((p) => p.userName).filter(Boolean);
  const mentionAt = (text: string, at: number) => mentionNameAt(text, at, memberNames);

  return (
    <div id={boardChatMessageDomId(msg._id)}>
      {showDate && (
        <div className={style.date_divider}>
          <span>{formatDate(msg.createdAt)}</span>
        </div>
      )}
      {isFirstUnread && (
        <div className={ws.unread_divider}>{i18n.t("boards:chat.unreadFrom")}</div>
      )}

      {msg.messageType === "system" ? (
        <div className={style.system_msg}>{msg.content}</div>
      ) : (
        <div
          className={`${style.message_group} ${isMine ? style.mine : ""} ${
            !groupStart ? style.consecutive : ""
          } ${chatUiStyle.messageExtras} ${active ? chatUiStyle.actionsVisible : ""}`}
          onClick={(e) => {
            if (canAct) e.stopPropagation();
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
                className={`${style.bubble} ${msg.isDeleted ? style.deleted : ""} ${
                  media ? style.bubble_media : ""
                } ${mentioned ? style.bubble_mention : ""}`}
                onPointerDown={() => canAct && press.onPointerDown(msg._id)}
                onPointerUp={press.onPointerUp}
                onPointerLeave={press.onPointerUp}
                onPointerCancel={press.onPointerUp}
                onClick={() => canAct && press.onTap(msg._id)}
              >
                {msg.isDeleted ? (
                  <span className={style.deleted_text}>
                    {i18n.t("boards:chat.deleted")}
                  </span>
                ) : (
                  <ChatMessageContent
                    message={msg}
                    onImageClick={actions.onImageClick}
                    onFileDownload={actions.onFileDownload}
                    inBubble
                    tone={isMine ? "own" : "other"}
                    showEditedMark={false}
                    mentionAt={mentionAt}
                  />
                )}
              </div>
              {compact ? timeMeta : null}
            </div>
            <div className={style.reactions}>
              <ChatReactionBar
                reactions={msg.reactions}
                currentUserId={currentUserId}
                disabled={!canReact}
                alignEnd={isMine}
                onToggle={(emoji) => actions.onToggleReaction(msg, emoji)}
                onAdd={(anchor) => actions.onOpenPicker(msg._id, anchor)}
              />
            </div>
            {actions.onOpenThread ? (
              <BoardChatThreadLink
                message={msg}
                participants={readParticipants}
                onOpen={() => actions.onOpenThread?.(msg._id)}
              />
            ) : null}
            {!compact && timeMeta ? (
              <div className={style.message_time_row}>{timeMeta}</div>
            ) : null}
          </div>
          {canAct ? (
            <div className={style.message_toolbar}>
              <ChatMessageActions
                variant="toolbar"
                isOwn={isMine}
                sheetOpen={active}
                onSheetClose={() => setActive(null)}
                onReply={() => actions.onReply(msg)}
                onPresetEmoji={(emoji) =>
                  actions.onToggleReaction(msg, emoji)
                }
                onOpenPicker={(anchor) =>
                  actions.onOpenPicker(msg._id, anchor)
                }
                onCopy={
                  !msg.isDeleted && msg.messageType === "text"
                    ? () => copyText(msg.content)
                    : undefined
                }
                onDelete={
                  isMine && !msg.isDeleted
                    ? () => actions.onDelete(msg._id)
                    : undefined
                }
                onEdit={
                  isMine && !msg.isDeleted && msg.messageType === "text"
                    ? () => {
                        setActive(null);
                        actions.onEdit(msg);
                      }
                    : undefined
                }
                onThread={
                  canReact && actions.onOpenThread ? () => actions.onOpenThread?.(msg._id) : undefined
                }
                onPinNotice={
                  actions.onPinNotice && canReact && actions.pinnedId !== msg._id
                    ? () => {
                        setActive(null);
                        actions.onPinNotice?.(msg);
                      }
                    : undefined
                }
              />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};

export default BoardChatMessageRow;
