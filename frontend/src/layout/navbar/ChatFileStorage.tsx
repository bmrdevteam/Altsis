import i18n from "i18n";
import Popup from "components/popup/Popup";
import MaterialList from "components/material/MaterialList";

type Props = {
  roomId: string;
  onClose: () => void;
};

/**
 * 채팅 「내 파일」. 드라이브 탭의 「받은 파일」과 같은 목록(components/material/MaterialList)을 이 채팅방 범위로 연다(#2386).
 * 내가 올린 파일뿐 아니라 이 방에서 받은 파일도 보이고, 범위를 「전체」로 넓힐 수 있다.
 */
const ChatFileStorage = ({ roomId, onClose }: Props) => (
  <Popup
    setState={onClose}
    closeBtn
    title={i18n.t("common:util.myFiles")}
    style={{ maxWidth: "640px", width: "100%", height: "560px" }}
  >
    <MaterialList home={{ scope: "room", roomId }} onLeave={onClose} />
  </Popup>
);

export default ChatFileStorage;
