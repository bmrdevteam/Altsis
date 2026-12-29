import i18n from "i18n";
import { ReactNode } from "react";
import style from "./chatUi.module.scss";

type Props = {
  variant: "own" | "other";
  sender?: ReactNode;
  time?: string;
  unreadCount?: number;
  wide?: boolean;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** 시간·읽음·메뉴를 말풍선 안이 아니라 옆에 둔다 (새 디자인 스타일) */
  metaOutside?: boolean;
};

const ChatMessageBubble = ({
  variant,
  sender,
  time,
  unreadCount = 0,
  wide,
  actions,
  children,
  className,
  metaOutside,
}: Props) => {
  const meta =
    time || unreadCount > 0 || actions ? (
      <div className={style.bubbleTimeRow}>
        {actions}
        {unreadCount > 0 || time ? (
          <div className={style.bubbleTimeMeta}>
            {unreadCount > 0 ? (
              <span
                className={style.unreadCount}
                aria-label={i18n.t("common:msgr.unread", { n: unreadCount })}
              >
                {unreadCount}
              </span>
            ) : null}
            {time ? <div className={style.bubbleTime}>{time}</div> : null}
          </div>
        ) : null}
      </div>
    ) : null;

  const bubble = (
    <div
      className={`${style.bubble} ${
        variant === "own" ? style.bubbleOwn : style.bubbleOther
      } ${wide ? style.bubbleWide : ""} ${className || ""}`}
    >
      {sender ? <div className={style.bubbleMeta}>{sender}</div> : null}
      <div>{children}</div>
      {metaOutside ? null : meta}
    </div>
  );

  if (!metaOutside) return bubble;

  return (
    <div
      className={`${style.bubbleLine} ${
        variant === "own" ? style.bubbleLineOwn : ""
      }`}
    >
      {bubble}
      {meta}
    </div>
  );
};

export default ChatMessageBubble;
