import i18n from "i18n";
import Svg from "assets/svg/Svg";
import style from "./boardChat.module.scss";
import { formatFileSize } from "./boardChatFormat";

type Props = {
  file: File;
  busy: boolean;
  onCancel: () => void;
  onSend: () => void;
};

/** 보내기 전에 담아 둔 파일(그림이면 미리보기)을 보여 준다. */
const BoardChatFilePreview = ({ file, busy, onCancel, onSend }: Props) => (
  <div className={style.file_preview_modal}>
    {file.type.startsWith("image/") ? (
      <img src={URL.createObjectURL(file)} alt="Preview" className={style.preview_image} />
    ) : (
      <div className={style.file_info}>
        <Svg type="file" width="32px" height="32px" />
        <div className={style.file_details}>
          <span className={style.file_name}>{file.name}</span>
          <span className={style.file_size}>{formatFileSize(file.size)}</span>
        </div>
      </div>
    )}
    <div className={style.preview_actions}>
      <button className={style.preview_cancel_btn} onClick={onCancel} disabled={busy}>
        {i18n.t("boards:chat.cancel")}
      </button>
      <button className={style.preview_send_btn} onClick={onSend} disabled={busy}>
        {busy ? i18n.t("boards:chat.uploading") : i18n.t("boards:chat.send")}
      </button>
    </div>
  </div>
);

export default BoardChatFilePreview;
