import ws from "./boardChatWorkspace.module.scss";

type Props = {
  onCancel: () => void;
};

/** 입력칸 위: 지금 메시지를 고치는 중이라는 띠 */
const BoardChatEditBanner = ({ onCancel }: Props) => (
  <div className={ws.edit_banner} role="status">
    <span>메시지 수정 중 · Esc를 누르면 취소돼요</span>
    <button type="button" onClick={onCancel}>
      취소
    </button>
  </div>
);

export default BoardChatEditBanner;
