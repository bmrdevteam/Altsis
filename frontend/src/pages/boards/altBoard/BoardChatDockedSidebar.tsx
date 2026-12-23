import i18n from "i18n";
import { ComponentProps, useState } from "react";
import { SidebarIcon } from "layout/navbar/chatUi/PanelIcons";
import BoardChatMemberSidebar from "./BoardChatMemberSidebar";
import style from "./boardChatContainer.module.scss";

/** 넓은 화면에서 보드 채팅 왼쪽에 붙는 방·멤버 열. 접어 두면 얇은 띠만 남는다. */
const COLLAPSED_KEY = "altBoardChat.dockedListCollapsed";

const readCollapsed = () => {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
};

type Props = Omit<
  ComponentProps<typeof BoardChatMemberSidebar>,
  "docked" | "onClose" | "onCollapse"
>;

const BoardChatDockedSidebar = (props: Props) => {
  const [collapsed, setCollapsed] = useState(readCollapsed);

  const toggle = () =>
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
      } catch {
        // 저장하지 못해도 화면에서는 접고 펼친다
      }
      return next;
    });

  if (!collapsed) {
    return <BoardChatMemberSidebar {...props} docked onCollapse={toggle} />;
  }

  return (
    <div className={style.nav_rail}>
      <button
        type="button"
        className={style.nav_rail_btn}
        onClick={toggle}
        aria-label={i18n.t("boards:chat.expandList")}
        title={i18n.t("boards:chat.expandList")}
      >
        <SidebarIcon collapsed />
      </button>
    </div>
  );
};

export default BoardChatDockedSidebar;
