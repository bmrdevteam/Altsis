import i18n from "i18n";
import { ReactNode, useState } from "react";
import { TChatRoom } from "types/chat";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import ChatRoomListItem from "../ChatRoomListItem";
import { ChatEmptyState, chatUiStyle } from "../chatUi";
import style from "../chat.module.scss";
import listStyle from "./chatRoomList.module.scss";

type TSectionKey = "pinned" | "board" | "direct" | "archived";

type Props = {
  rooms: TChatRoom[];
  boardRooms: TChatRoom[];
  archivedRooms: TChatRoom[];
  /** 2단(목록과 대화를 나란히): 사이드바로 쓰여 한 줄짜리 촘촘한 줄로 보인다 */
  split: boolean;
  activeRoomId?: string;
  activeBoardRoomId?: string;
  currentUserId: string;
  currentUserObjId: string;
  getRoomDisplayName: (room: TChatRoom) => string;
  onRoomClick: (room: TChatRoom) => void;
  onBoardRoomClick: (room: TChatRoom) => void;
  onPin: (room: TChatRoom) => void;
  onShowStorage: (room: TChatRoom) => void;
  onArchive: (room: TChatRoom) => void;
  onLeave: (room: TChatRoom) => void;
  onNewChat: () => void;
};

const COLLAPSED_KEY = "altsis:chatListCollapsed";
const DEFAULT_COLLAPSED: TSectionKey[] = ["archived"];

const loadCollapsed = (): TSectionKey[] => {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return Array.isArray(parsed) ? parsed : DEFAULT_COLLAPSED;
  } catch {
    return DEFAULT_COLLAPSED;
  }
};

const hasUnread = (list: TChatRoom[]) =>
  list.some((r) => (r.unreadCount ?? 0) > 0);

/**
 * 메시지 창 왼쪽(또는 작은 창 전체)의 대화 목록. 채널톡처럼 탭 없이 한 목록에
 * 고정 · 보드 채팅 · 다이렉트 메시지 · 보관함 묶음을 두고, 묶음 제목을 눌러 접고 편다.
 */
const ChatRoomListPanel = ({
  rooms,
  boardRooms,
  archivedRooms,
  split,
  activeRoomId,
  activeBoardRoomId,
  currentUserId,
  currentUserObjId,
  getRoomDisplayName,
  onRoomClick,
  onBoardRoomClick,
  onPin,
  onShowStorage,
  onArchive,
  onLeave,
  onNewChat,
}: Props) => {
  const [nameQuery, setNameQuery] = useState("");
  const [collapsed, setCollapsed] = useState<TSectionKey[]>(loadCollapsed);

  const toggleSection = (key: TSectionKey) =>
    setCollapsed((prev) => {
      const next = prev.includes(key)
        ? prev.filter((k) => k !== key)
        : [...prev, key];
      try {
        window.localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
      } catch {
        // 저장 못 해도 이번 화면에서는 접힘이 유지된다
      }
      return next;
    });

  // 방 이름·보드 이름·참여자 이름으로 거르기. 찾는 동안에는 접힌 묶음도 펼쳐 보여 준다.
  const query = nameQuery.trim().toLowerCase();
  const matchesName = (r: TChatRoom) =>
    !query ||
    getRoomDisplayName(r).toLowerCase().includes(query) ||
    (r.boardName || "").toLowerCase().includes(query) ||
    r.participants.some((p) => p.userName?.toLowerCase().includes(query));
  const isOpen = (key: TSectionKey) => !!query || !collapsed.includes(key);

  const pinned = rooms.filter((r) => r.isPinned && matchesName(r));
  const direct = rooms.filter((r) => !r.isPinned && matchesName(r));
  const boards = boardRooms.filter(matchesName);
  const archived = archivedRooms.filter(matchesName);

  const renderRoom = (r: TChatRoom, kind: "board" | "direct" | "archived") => (
    <ChatRoomListItem
      key={r._id}
      room={r}
      dense={split}
      isActive={(kind === "board" ? activeBoardRoomId : activeRoomId) === r._id}
      isArchived={kind === "archived"}
      currentUserId={currentUserId}
      currentUserObjId={currentUserObjId}
      onClick={kind === "board" ? onBoardRoomClick : onRoomClick}
      hideMenu={kind === "board"}
      onPin={onPin}
      onShowStorage={onShowStorage}
      onArchive={onArchive}
      onLeave={onLeave}
    />
  );

  const section = (
    key: TSectionKey,
    title: string,
    list: TChatRoom[],
    body: ReactNode,
    action?: ReactNode,
  ) => {
    const open = isOpen(key);
    return (
      <div className={listStyle.section} key={key}>
        <div className={listStyle.sectionHeader}>
          <button
            type="button"
            className={`${listStyle.sectionToggle} ${
              open ? "" : listStyle.sectionToggleCollapsed
            }`}
            aria-expanded={open}
            onClick={() => toggleSection(key)}
          >
            <Svg type="chevronDown" width="12px" height="12px" />
            {title}
            {!open && hasUnread(list) ? (
              <span
                className={listStyle.sectionDot}
                aria-label={i18n.t("common:msgr.hasUnread")}
              />
            ) : null}
          </button>
          {action}
        </div>
        {open ? body : null}
      </div>
    );
  };

  if (
    rooms.length === 0 &&
    boardRooms.length === 0 &&
    archivedRooms.length === 0
  ) {
    return (
      <div className={chatUiStyle.listShell}>
        <ChatEmptyState
          icon={
            <Svg
              type="chatBubble"
              width="48px"
              height="48px"
              style={{ fill: "var(--accent-4, #ccc)" }}
            />
          }
          title={i18n.t("common:msgr.noRooms")}
          action={
            <Button type="ghost" onClick={onNewChat}>
              {i18n.t("common:msgr.startNew")}
            </Button>
          }
        />
      </div>
    );
  }

  const nothingMatches =
    !!query &&
    !pinned.length &&
    !direct.length &&
    !boards.length &&
    !archived.length;

  return (
    <div className={chatUiStyle.listShell}>
      <div className={style.list_search}>
        <Svg type="search" width="14px" height="14px" />
        <input
          type="search"
          value={nameQuery}
          onChange={(e) => setNameQuery(e.target.value)}
          placeholder={i18n.t("common:msgr.find")}
          aria-label={i18n.t("common:msgr.find")}
        />
      </div>
      <div className={`${chatUiStyle.listItems} ${listStyle.items}`}>
        {nothingMatches ? (
          <div className={style.list_no_match}>{i18n.t("common:msgr.noMatch")}</div>
        ) : (
          <>
            {pinned.length > 0 &&
              section(
                "pinned",
                i18n.t("common:msgr.pinned"),
                pinned,
                pinned.map((r) => renderRoom(r, "direct")),
              )}
            {(boards.length > 0 || !query) &&
              section(
                "board",
                i18n.t("common:msgr.boardChat"),
                boards,
                boards.length ? (
                  boards.map((r) => renderRoom(r, "board"))
                ) : (
                  <div className={listStyle.sectionEmpty}>
                    {i18n.t("common:msgr.boardChatHint")}
                  </div>
                ),
              )}
            {(direct.length > 0 || !query) &&
              section(
                "direct",
                i18n.t("common:msgr.direct"),
                direct,
                <>
                  {direct.map((r) => renderRoom(r, "direct"))}
                  {!query && (
                    <button
                      type="button"
                      className={listStyle.newChatRow}
                      onClick={onNewChat}
                    >
                      <span className={listStyle.denseIcon} aria-hidden>
                        <Svg type="userPlus" width="14px" height="14px" />
                      </span>
                      {i18n.t("common:msgr.newChat")}
                    </button>
                  )}
                </>,
                <button
                  type="button"
                  className={listStyle.sectionAdd}
                  onClick={onNewChat}
                  title={i18n.t("common:msgr.newChat")}
                  aria-label={i18n.t("common:msgr.newChat")}
                >
                  +
                </button>,
              )}
            {archived.length > 0 &&
              section(
                "archived",
                i18n.t("common:msgr.archive", { n: archived.length }),
                archived,
                <div className={listStyle.archivedBody}>
                  {archived.map((r) => renderRoom(r, "archived"))}
                </div>,
              )}
          </>
        )}
      </div>
    </div>
  );
};

export default ChatRoomListPanel;
