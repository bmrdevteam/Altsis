import { useState } from "react";
import { TChatRoom } from "types/chat";
import Button from "components/button/Button";
import Svg from "assets/svg/Svg";
import ChatRoomListItem from "../ChatRoomListItem";
import { ChatEmptyState, chatUiStyle } from "../chatUi";
import style from "../chat.module.scss";

export type TChatListTab = "direct" | "board";

type Props = {
  listTab: TChatListTab;
  onListTabChange: (tab: TChatListTab) => void;
  rooms: TChatRoom[];
  boardRooms: TChatRoom[];
  archivedRooms: TChatRoom[];
  /** 2단(목록과 대화를 나란히): 이름 찾기 칸과 알약 모양 탭 */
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

/** 메시지 창 왼쪽(또는 작은 창 전체)의 1:1·보드 채팅 목록 */
const ChatRoomListPanel = ({
  listTab,
  onListTabChange,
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
  const [showArchived, setShowArchived] = useState(false);

  // 2단 목록 위 "이름으로 찾기" — 방 이름·참여자 이름으로 거르기
  const query = split ? nameQuery.trim().toLowerCase() : "";
  const matchesName = (r: TChatRoom) =>
    !query ||
    getRoomDisplayName(r).toLowerCase().includes(query) ||
    (r.boardName || "").toLowerCase().includes(query) ||
    r.participants.some((p) => p.userName?.toLowerCase().includes(query));
  const shownRooms = rooms.filter(matchesName);
  const shownBoardRooms = boardRooms.filter(matchesName);
  const shownArchivedRooms = archivedRooms.filter(matchesName);
  const noMatch = <div className={style.list_no_match}>찾는 이름이 없습니다</div>;

  return (
    <div className={chatUiStyle.listShell}>
      <div
        className={`${style.list_tabs} ${split ? style.list_tabs_pill : ""}`}
        role="tablist"
        aria-label="채팅 목록"
      >
        <button
          type="button"
          role="tab"
          aria-selected={listTab === "direct"}
          className={`${style.list_tab} ${
            listTab === "direct" ? style.list_tab_active : ""
          }`}
          onClick={() => onListTabChange("direct")}
        >
          메시지
          {rooms.some((r) => (r.unreadCount ?? 0) > 0) ? (
            <span className={style.list_tab_dot} aria-hidden />
          ) : null}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={listTab === "board"}
          className={`${style.list_tab} ${
            listTab === "board" ? style.list_tab_active : ""
          }`}
          onClick={() => onListTabChange("board")}
        >
          보드
          {boardRooms.some((r) => (r.unreadCount ?? 0) > 0) ? (
            <span className={style.list_tab_dot} aria-hidden />
          ) : null}
        </button>
      </div>
      {split && (
        <div className={style.list_search}>
          <Svg type="search" width="14px" height="14px" />
          <input
            type="search"
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
            placeholder="이름으로 찾기"
            aria-label="이름으로 찾기"
          />
        </div>
      )}
      <div className={chatUiStyle.listItems}>
        {listTab === "direct" ? (
          rooms.length === 0 ? (
            <ChatEmptyState
              icon={
                <Svg
                  type="chatBubble"
                  width="48px"
                  height="48px"
                  style={{ fill: "var(--accent-4, #ccc)" }}
                />
              }
              title="채팅방이 없습니다"
              action={
                <Button type="ghost" onClick={onNewChat}>
                  새 채팅 시작하기
                </Button>
              }
            />
          ) : shownRooms.length === 0 ? (
            noMatch
          ) : (
            shownRooms.map((r) => (
              <ChatRoomListItem
                key={r._id}
                room={r}
                isActive={activeRoomId === r._id}
                currentUserId={currentUserId}
                currentUserObjId={currentUserObjId}
                onClick={onRoomClick}
                onPin={onPin}
                onShowStorage={onShowStorage}
                onArchive={onArchive}
                onLeave={onLeave}
              />
            ))
          )
        ) : boardRooms.length === 0 ? (
          <ChatEmptyState
            icon={
              <Svg
                type="chatBubble"
                width="48px"
                height="48px"
                style={{ fill: "var(--accent-4, #ccc)" }}
              />
            }
            title="보드 채팅이 없습니다"
            subtitle="보드 채팅 탭에서 대화를 시작해 보세요"
          />
        ) : shownBoardRooms.length === 0 ? (
          noMatch
        ) : (
          shownBoardRooms.map((r) => (
            <ChatRoomListItem
              key={r._id}
              room={r}
              isActive={activeBoardRoomId === r._id}
              currentUserId={currentUserId}
              currentUserObjId={currentUserObjId}
              onClick={onBoardRoomClick}
              hideMenu
            />
          ))
        )}
        {listTab === "direct" &&
          showArchived &&
          shownArchivedRooms.length > 0 && (
            <div className={style.archived_list}>
              {shownArchivedRooms.map((r) => (
                <ChatRoomListItem
                  key={r._id}
                  room={r}
                  isActive={activeRoomId === r._id}
                  isArchived
                  currentUserId={currentUserId}
                  currentUserObjId={currentUserObjId}
                  onClick={onRoomClick}
                  onShowStorage={onShowStorage}
                  onArchive={onArchive}
                  onLeave={onLeave}
                />
              ))}
            </div>
          )}
      </div>
      {listTab === "direct" && (
        <div className={chatUiStyle.listFooter}>
          <Button
            type="ghost"
            onClick={onNewChat}
            style={{ width: "100%" }}
          >
            새 채팅
          </Button>
          {archivedRooms.length > 0 && (
            <Button
              type="ghost"
              onClick={() => setShowArchived(!showArchived)}
              style={{ width: "100%" }}
            >
              <span className={style.archived_toggle}>
                <Svg
                  type="archive"
                  width="14px"
                  height="14px"
                  style={{ fill: "var(--accent-1)" }}
                />
                보관함 ({archivedRooms.length})
                <Svg
                  type="chevronDown"
                  width="14px"
                  height="14px"
                  style={{
                    fill: "var(--accent-1)",
                    transform: showArchived ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.2s",
                  }}
                />
              </span>
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default ChatRoomListPanel;
