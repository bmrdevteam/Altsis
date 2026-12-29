import i18n from "i18n";
import { TChatRoomNotice } from "types/chat";
import Svg from "assets/svg/Svg";
import { formatDate } from "./boardChatFormat";
import ws from "./boardChatWorkspace.module.scss";

type Props = {
  notice: TChatRoomNotice;
  /** 보드 관리자·작성자면 내리기 버튼을 보인다 */
  canManage?: boolean;
  onOpen: () => void;
  onUnpin: () => void;
};

/** 방 위에 고정한 공지 한 줄. 누르면 원래 메시지로 옮겨 간다. */
const BoardChatNoticeBar = ({ notice, canManage, onOpen, onUnpin }: Props) => {
  const meta = [notice.senderName, notice.sentAt ? formatDate(notice.sentAt) : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={ws.notice_bar} role="region" aria-label={i18n.t("boards:chat.notice.aria")}>
      <span className={ws.notice_icon} aria-hidden>
        <Svg type="pin" width="16px" height="16px" />
      </span>
      <button
        type="button"
        className={ws.notice_body}
        onClick={onOpen}
        title={i18n.t("boards:chat.notice.go")}
      >
        <span className={ws.notice_text}>{notice.content}</span>
        {meta ? <span className={ws.notice_meta}>{meta}</span> : null}
      </button>
      {canManage ? (
        <button
          type="button"
          className={ws.notice_unpin}
          onClick={onUnpin}
          aria-label={i18n.t("boards:chat.notice.unpin")}
          title={i18n.t("boards:chat.notice.unpin")}
        >
          <Svg type="pinOff" width="16px" height="16px" />
        </button>
      ) : null}
    </div>
  );
};

export default BoardChatNoticeBar;
