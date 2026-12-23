import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { TChatRoom } from "types/chat";
import { useTheme } from "contexts/themeContext";
import Svg from "assets/svg/Svg";
import { ChatListRow } from "./chatUi";
import { BellIcon } from "./chatUi/PanelIcons";
import style from "./chat.module.scss";
import listStyle from "./chatWindow/chatRoomList.module.scss";
import { profileSrc } from "utils/avatarFallback";
import BoardChatTile from "./chatUi/BoardChatTile";
import { shownLastMessage } from "./chatUi/chatMessageExtras";

type Props = {
  room: TChatRoom;
  isActive: boolean;
  currentUserId: string;
  currentUserObjId: string;
  isArchived?: boolean;
  hideMenu?: boolean;
  /** 사이드바용 한 줄짜리 줄: 작은 아이콘, 이름, 안 읽은 수만 보인다 */
  dense?: boolean;
  onClick: (room: TChatRoom) => void;
  onPin?: (room: TChatRoom) => void;
  onShowStorage?: (room: TChatRoom) => void;
  onArchive?: (room: TChatRoom) => void;
  onLeave?: (room: TChatRoom) => void;
};

const ChatRoomListItem = ({
  room,
  isActive,
  currentUserId,
  isArchived = false,
  hideMenu = false,
  dense = false,
  onClick,
  onPin,
  onShowStorage,
  onArchive,
  onLeave,
}: Props) => {
  // 새 디자인 스타일: 1:1 대화에는 인원 수 "(2)"를 붙이지 않는다
  const hideCount =
    useTheme().designStyle === "modern" && room.type === "direct";
  const displayName = (() => {
    if (room.type === "board") {
      if (room.isGeneral) {
        return room.boardName || room.name || i18n.t("common:msgr.general");
      }
      const boardLabel = room.boardName || i18n.t("common:msgr.board");
      return `${boardLabel} · ${room.name || i18n.t("common:msgr.teamRoom")}`;
    }
    if (room.name) return room.name;
    const others = room.participants.filter((p) => p.userId !== currentUserId);
    if (others.length === 0) return i18n.t("common:msgr.chat");
    return others.map((p) => p.userName || p.userId).join(", ");
  })();

  const formatTime = (dateString?: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const now = new Date();
    const diffDays = Math.floor(
      (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24),
    );

    if (diffDays === 0) {
      return date.toLocaleTimeString(intlLocale(), {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (diffDays === 1) {
      return i18n.t("common:msgr.yesterday");
    } else if (diffDays < 7) {
      return i18n.t("common:msgr.daysAgo", { n: diffDays });
    }
    return date.toLocaleDateString(intlLocale(), {
      month: "short",
      day: "numeric",
    });
  };

  const unreadCount = room.unreadCount ?? 0;

  const boardTile = (size: number, className?: string) => (
    <BoardChatTile
      boardId={room.board}
      boardName={room.boardName || displayName}
      coverColor={room.boardCoverColor}
      coverImage={room.boardCoverImage}
      chatIcon={room.boardChatIcon}
      size={size}
      className={className}
    />
  );

  const renderAvatar = () => {
    if (room.type === "board") return boardTile(40);
    if (room.type === "direct") {
      const other = room.participants.find((p) => p.userId !== currentUserId);
      return (
        <img
          src={profileSrc(other?.profile, other?.userName, other?.user)}
          alt={displayName}
          className={style.chat_list_avatar}
        />
      );
    }

    const others = room.participants
      .filter((p) => p.userId !== currentUserId)
      .slice(0, 3);

    if (others.length <= 1) {
      return (
        <img
          src={profileSrc(others[0]?.profile, others[0]?.userName, others[0]?.user)}
          alt={displayName}
          className={style.chat_list_avatar}
        />
      );
    }

    return (
      <div className={style.stacked_avatars}>
        {others.map((p, i) => (
          <img
            key={p.userId}
            src={profileSrc(p.profile, p.userName, p.user)}
            alt={p.userName || p.userId}
            className={style.stacked_avatar}
            style={{ zIndex: others.length - i }}
          />
        ))}
      </div>
    );
  };

  const renderDenseLeading = () => {
    if (room.type === "board") return boardTile(24);
    if (room.type === "direct") {
      const other = room.participants.find((p) => p.userId !== currentUserId);
      return (
        <img
          src={profileSrc(other?.profile, other?.userName, other?.user)}
          alt=""
          className={listStyle.denseAvatar}
        />
      );
    }
    return (
      <span className={listStyle.denseIcon} aria-hidden>
        <Svg type="users" width="14px" height="14px" />
      </span>
    );
  };

  // 알림을 끈 보드 채팅방: 종 표시, 안 읽은 수는 흐리게 (상단바 합계에는 세지 않는다)
  const mutedMark = room.isMuted ? (
    <span className={style.muted_icon} title={i18n.t("common:msgr.muted")} aria-label={i18n.t("common:msgr.muted")}>
      <BellIcon off />
    </span>
  ) : null;
  const unreadBadge =
    unreadCount > 0 || mutedMark ? (
      <>
        {mutedMark}
        {unreadCount > 0 ? (
          <span
            className={`${style.unread_badge} ${room.isMuted ? style.unread_badge_muted : ""}`}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </>
    ) : undefined;

  const preview = room.lastMessage ? (
    <div className={style.chat_list_preview}>
      <span className={style.preview_text}>
        {room.type === "group" && room.lastMessage.senderName
          ? `${room.lastMessage.senderName}: `
          : ""}
        {shownLastMessage(room.lastMessage.content)}
      </span>
      {unreadBadge}
    </div>
  ) : undefined;

  return (
    <ChatListRow
      title={displayName}
      count={hideCount || dense ? undefined : room.participants.length}
      className={
        dense
          ? `${listStyle.denseRow} ${unreadCount > 0 ? listStyle.denseUnread : ""}`
          : undefined
      }
      time={
        dense ? (
          <span className={style.chat_list_preview}>{unreadBadge}</span>
        ) : (
          <>
            {room.isPinned && (
              <Svg
                type="pin"
                width="12px"
                height="12px"
                style={{ fill: "var(--accent-3)", marginRight: 4 }}
              />
            )}
            {formatTime(room.lastMessage?.sentAt)}
          </>
        )
      }
      preview={dense ? undefined : preview}
      leading={dense ? renderDenseLeading() : renderAvatar()}
      active={isActive}
      onClick={() => onClick(room)}
      menuItems={
        hideMenu
          ? undefined
          : [
              ...(!isArchived
                ? [
                    {
                      key: "pin",
                      label: room.isPinned ? i18n.t("common:msgr.unpin") : i18n.t("common:msgr.pinned"),
                      icon: (
                        <Svg
                          type={room.isPinned ? "pinOff" : "pin"}
                          width="16px"
                          height="16px"
                        />
                      ),
                      onClick: () => onPin?.(room),
                    },
                  ]
                : []),
              {
                key: "files",
                label: i18n.t("common:msgr.myFiles"),
                icon: <Svg type="file" width="16px" height="16px" />,
                onClick: () => onShowStorage?.(room),
              },
              {
                key: "archive",
                label: isArchived ? i18n.t("common:msgr.unarchive") : i18n.t("common:msgr.toArchive"),
                icon: (
                  <Svg
                    type={isArchived ? "unarchive" : "archive"}
                    width="16px"
                    height="16px"
                    style={{ fill: "var(--accent-2)" }}
                  />
                ),
                onClick: () => onArchive?.(room),
              },
              {
                key: "leave",
                label: i18n.t("common:msgr.leave"),
                danger: true,
                icon: <Svg type="logout" width="16px" height="16px" />,
                onClick: () => onLeave?.(room),
              },
            ]
      }
    />
  );
};

export default ChatRoomListItem;
