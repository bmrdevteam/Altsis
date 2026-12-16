import { TChatMessage } from "types/chat";
import defaultProfilePic from "assets/img/default_profile.png";
import style from "./boardChat.module.scss";
import { formatTime } from "./boardChatFormat";

/**
 * 다른 사람 메시지 묶음의 첫 줄(보낸 사람 이름).
 * 좁은 채팅 칸(휴대폰)에서는 작은 프로필 사진과 보낸 시간도 이 줄에 함께 보여 주고,
 * 그 아래 말풍선이 줄 전체 폭을 쓰게 한다(넓은 화면에서는 사진·시간을 숨긴다).
 */
const ChatSenderLine = ({
  message,
}: {
  message: Pick<TChatMessage, "senderName" | "senderProfile" | "createdAt">;
}) => (
  <div className={style.sender_line}>
    <img
      className={style.sender_line_avatar}
      src={message.senderProfile || defaultProfilePic}
      alt=""
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = defaultProfilePic;
      }}
    />
    <span className={style.sender_name}>{message.senderName}</span>
    <span className={style.sender_line_time}>
      {formatTime(message.createdAt)}
    </span>
  </div>
);

export default ChatSenderLine;
