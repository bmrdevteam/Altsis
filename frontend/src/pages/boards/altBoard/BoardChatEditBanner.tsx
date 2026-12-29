import i18n from "i18n";
import ws from "./boardChatWorkspace.module.scss";

type Props = {
  onCancel: () => void;
};

/** 입력칸 위: 지금 메시지를 고치는 중이라는 띠 */
const BoardChatEditBanner = ({ onCancel }: Props) => (
  <div className={ws.edit_banner} role="status">
    <span>{i18n.t("boards:chat.editing")}</span>
    <button type="button" onClick={onCancel}>
      {i18n.t("boards:chat.cancel")}
    </button>
  </div>
);

export default BoardChatEditBanner;
