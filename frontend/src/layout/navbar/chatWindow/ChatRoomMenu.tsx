import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import { TChatRoom } from "types/chat";
import Svg from "assets/svg/Svg";
import { chatUiStyle } from "../chatUi";
import style from "../chat.module.scss";

type Props = {
  room: TChatRoom;
  onPin: () => void;
  onShowStorage: () => void;
  onArchive: () => void;
  onLeave: () => void;
};

/** 열린 1:1·그룹 대화의 … 메뉴(고정, 내 파일, 보관). 나가기는 여럿이 있는 방에만 있다. */
const ChatRoomMenu = ({ room, onPin, onShowStorage, onArchive, onLeave }: Props) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const pick = (action: () => void) => () => {
    setOpen(false);
    action();
  };

  return (
    <div ref={menuRef} className={style.room_actions}>
      <button
        type="button"
        className={chatUiStyle.iconBtn}
        onClick={() => setOpen(!open)}
        title={i18n.t("common:msgr.menu")}
      >
        <Svg type="verticalDots" width="16px" height="16px" style={{ fill: "var(--accent-1, #333)" }} />
      </button>
      {open && (
        <div className={style.menu_dropdown}>
          <div className={style.menu_item} onClick={pick(onPin)}>
            <Svg type={room.isPinned ? "pinOff" : "pin"} width="16px" height="16px" />
            <span>{room.isPinned ? i18n.t("common:msgr.unpin") : i18n.t("common:msgr.pinned")}</span>
          </div>
          <div className={style.menu_item} onClick={pick(onShowStorage)}>
            <Svg type="file" width="16px" height="16px" />
            <span>{i18n.t("common:msgr.myFiles")}</span>
          </div>
          <div className={style.menu_item} onClick={pick(onArchive)}>
            <Svg type={room.isArchived ? "unarchive" : "archive"} width="16px" height="16px" style={{ fill: "var(--accent-2)" }} />
            <span>{room.isArchived ? i18n.t("common:msgr.unarchive") : i18n.t("common:msgr.toArchive")}</span>
          </div>
          {room.type !== "direct" && (
            <div className={`${style.menu_item} ${style.danger}`} onClick={pick(onLeave)}>
              <Svg type="logout" width="16px" height="16px" />
              <span>{i18n.t("common:msgr.leave")}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ChatRoomMenu;
