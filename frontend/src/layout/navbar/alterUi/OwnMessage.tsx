import i18n from "i18n";
import { useState, type ReactNode } from "react";
import ChatMessageBubble from "layout/navbar/chatUi/ChatMessageBubble";
import AnswerIcon from "./answerIcons";
import { copyPlainText } from "./answerExport";
import MessageActions, { type TMessageAction } from "./MessageActions";
import style from "./AnswerActions.module.scss";

type Props = {
  text: string;
  /** 함께 보낸 파일 */
  files?: ReactNode;
  time?: string;
  /** 「고치기」: 이 말을 입력란에 다시 넣는다. */
  onEdit?: () => void;
};

/** 내가 보낸 말 하나와 복사·고치기 */
const OwnMessage = ({ text, files, time, onEdit }: Props) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!(await copyPlainText(text))) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };
  const items: TMessageAction[] = [];
  if (text) items.push({ key: "copy", label: i18n.t(copied ? "alter:ui.copied" : "alter:ui.copy"), icon: <AnswerIcon name="copy" size={18} />, onSelect: () => void copy(), quick: true, done: copied });
  if (text && onEdit) items.push({ key: "edit", label: i18n.t("alter:answer.edit"), icon: <AnswerIcon name="edit" size={18} />, onSelect: onEdit, quick: true });
  return (
    <MessageActions own label={i18n.t("alter:answer.mine")} items={items}>
      <ChatMessageBubble variant="own" metaOutside time={time}>
        <span className={style.srOnly}>{i18n.t("alter:panel.me")}</span>
        {files}
        {text ? <div className={style.ownText}>{text}</div> : null}
      </ChatMessageBubble>
    </MessageActions>
  );
};

export default OwnMessage;
