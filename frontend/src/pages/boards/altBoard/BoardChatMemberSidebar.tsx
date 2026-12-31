import { KeyboardEvent, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import { TBoard } from "types/board";
import { TChatRoom } from "types/chat";
import Svg from "assets/svg/Svg";
import { BellIcon, SidebarIcon } from "layout/navbar/chatUi/PanelIcons";
import { avatarFallback, profileSrc } from "utils/avatarFallback";
import { TDirectChats } from "utils/directChats";
import style from "./boardChatContainer.module.scss";
import ws from "./boardChatWorkspace.module.scss";

type Member = {
  user: string;
  userId: string;
  userName: string;
  profile?: string;
};

type Props = {
  members: Member[];
  board: TBoard;
  rooms: TChatRoom[];
  selectedRoomId?: string | null;
  myUserId?: string;
  /** 메시지 창의 1:1: 멤버마다 안 읽은 수와 지금 열린 상대 */
  directChats: TDirectChats;
  canManageRooms: boolean;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: () => void;
  /** 없으면 이름을 누를 수 없다(학부모) */
  onDMClick?: (member: Member) => void;
  onClose?: () => void;
  /** 넓은 화면(모던)에서 채팅 왼쪽에 붙는 열: 제목 없이, 접기 단추는 onCollapse로 */
  docked?: boolean;
  /** 왼쪽 열을 접는다(넓은 화면에서만) */
  onCollapse?: () => void;
};

/** 방 줄 오른쪽: 알림을 끈 방은 종 표시와 흐린 안 읽은 수 */
const RoomUnread = ({ room }: { room: TChatRoom }) => {
  const unread = room.unreadCount ?? 0;
  return (
    <>
      {room.isMuted && (
        <span className={ws.muted_icon} title={i18n.t("boards:chat.muted")} aria-label={i18n.t("boards:chat.muted")}>
          <BellIcon off />
        </span>
      )}
      {unread > 0 && (
        <span className={`${style.sidebar_unread} ${room.isMuted ? ws.muted_room : ""}`}>
          {unread}
        </span>
      )}
    </>
  );
};

const membersCollapsedKey = (boardId: string) =>
  `altBoardChat.membersCollapsed.${boardId}`;

const BoardChatMemberSidebar = ({
  members,
  board,
  rooms,
  selectedRoomId,
  myUserId,
  directChats,
  canManageRooms,
  onSelectRoom,
  onCreateRoom,
  onDMClick,
  onClose,
  docked = false,
  onCollapse,
}: Props) => {
  const { t } = useTranslation("boards");
  const [membersCollapsed, setMembersCollapsed] = useState(true);

  useEffect(() => {
    if (!board._id) return;
    try {
      const saved = localStorage.getItem(membersCollapsedKey(board._id));
      if (saved === null) {
        setMembersCollapsed(true);
      } else {
        setMembersCollapsed(saved === "1");
      }
    } catch {
      setMembersCollapsed(true);
    }
  }, [board._id]);

  const toggleMembersCollapsed = () => {
    setMembersCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(
          membersCollapsedKey(board._id),
          next ? "1" : "0"
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const getRoleLabel = (member: Member): string | null => {
    const role = board.altBoardRole?.[member.user];
    if (role === "admin") return t("chat.role.admin");
    if (role === "writer") return t("chat.role.writer");
    return null;
  };

  const generalRoom = rooms.find((r) => r.isGeneral);
  const teamRooms = rooms.filter((r) => !r.isGeneral);
  const showMembers = docked || !membersCollapsed;
  const unreadFrom = (member: Member) => (onDMClick && directChats.unread[member.user]) || 0;
  const memberUnread = members.reduce((sum, member) => sum + unreadFrom(member), 0);

  return (
    <div
      className={docked ? style.nav_docked : style.nav_panel}
      role={docked ? "navigation" : "dialog"}
      aria-label={t("chat.list")}
      onClick={(e) => e.stopPropagation()}
    >
      {!docked && (
        <div className={style.nav_panel_header}>
          <span className={style.nav_panel_title}>{t("chat.list")}</span>
          {onClose && (
            <button
              type="button"
              className={style.nav_close_btn}
              onClick={onClose}
              aria-label={t("chat.close")}
              title={t("chat.close")}
            >
              <Svg type="x" width="16px" height="16px" />
            </button>
          )}
        </div>
      )}

      <div className={style.sidebar_section}>
        <div className={style.sidebar_header_row}>
          <div className={style.sidebar_header}>{t("chat.boardChat")}</div>
          {canManageRooms && !docked && (
            <button
              type="button"
              className={style.sidebar_add_btn}
              onClick={onCreateRoom}
              title={t("chat.createRoom")}
              aria-label={t("chat.createRoom")}
            >
              +
            </button>
          )}
          {docked && onCollapse && (
            <button
              type="button"
              className={style.sidebar_add_btn}
              onClick={onCollapse}
              title={t("chat.collapseList")}
              aria-label={t("chat.collapseList")}
            >
              <SidebarIcon />
            </button>
          )}
        </div>

        {generalRoom && (
          <div
            className={`${style.sidebar_item} ${
              selectedRoomId === generalRoom._id
                ? style.active
                : ""
            }`}
            onClick={() => onSelectRoom(generalRoom._id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectRoom(generalRoom._id);
              }
            }}
          >
            <div className={style.sidebar_avatar}>{t("chat.generalAvatar")}</div>
            <span className={style.sidebar_name}>{t("chat.general")}</span>
            <RoomUnread room={generalRoom} />
          </div>
        )}

        {teamRooms.length > 0 && (
          <div className={style.sidebar_subheader}>{t("chat.teamRooms")}</div>
        )}

        {teamRooms.map((room) => (
          <div
            key={room._id}
            className={`${style.sidebar_item} ${
              selectedRoomId === room._id
                ? style.active
                : ""
            }`}
            onClick={() => onSelectRoom(room._id)}
            title={room.description || room.name}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectRoom(room._id);
              }
            }}
          >
            <div
              className={`${style.sidebar_avatar} ${style.sidebar_avatar_topic}`}
              aria-label={t("chat.private")}
            >
              {t("chat.lockAvatar")}
            </div>
            <span className={style.sidebar_name}>{room.name || t("chat.teamRoom")}</span>
            <RoomUnread room={room} />
          </div>
        ))}

        {docked && canManageRooms && (
          <button
            type="button"
            className={style.sidebar_create_row}
            onClick={onCreateRoom}
          >
            {t("chat.addRoom")}
          </button>
        )}
      </div>

      <div className={style.sidebar_section}>
        {docked ? (
          <div className={style.sidebar_header}>{t("chat.memberCount", { n: members.length })}</div>
        ) : (
          <button
            type="button"
            className={style.sidebar_header_toggle}
            onClick={toggleMembersCollapsed}
            aria-expanded={!membersCollapsed}
          >
            <span>{t("chat.memberCountParen", { n: members.length })}</span>
            <span className={style.sidebar_header_end}>
              {membersCollapsed && memberUnread > 0 && (
                <span className={style.sidebar_unread}>{memberUnread}</span>
              )}
              <span className={style.sidebar_chevron}>
                {membersCollapsed ? "▸" : "▾"}
              </span>
            </span>
          </button>
        )}
        {showMembers &&
          members.map((member) => {
            const roleLabel = getRoleLabel(member);
            const unread = unreadFrom(member);
            const openDM = member.user === myUserId ? undefined : onDMClick;
            const press = openDM && {
              onClick: () => openDM(member),
              title: t("chat.messageTo", { name: member.userName }),
              role: "button",
              tabIndex: 0,
              onKeyDown: (e: KeyboardEvent) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openDM(member);
                }
              },
            };
            return (
              <div
                key={member.user}
                className={`${style.sidebar_item} ${press ? "" : style.sidebar_item_static} ${
                  directChats.openUser === member.user ? style.active : ""
                }`}
                {...press}
              >
                <div className={style.sidebar_avatar}>
                  <img
                    src={profileSrc(member.profile, member.userName, member.user)}
                    alt=""
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = avatarFallback(member.userName, member.user);
                    }}
                  />
                </div>
                <span className={style.sidebar_name}>{member.userName}</span>
                {roleLabel && (
                  <span className={style.sidebar_role}>{roleLabel}</span>
                )}
                {unread > 0 && <span className={style.sidebar_unread}>{unread}</span>}
              </div>
            );
          })}
      </div>
    </div>
  );
};

export default BoardChatMemberSidebar;
