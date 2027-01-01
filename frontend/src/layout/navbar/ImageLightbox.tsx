import i18n from "i18n";
import useEscapeLayer from "components/popup/useEscapeLayer";
import Svg from "assets/svg/Svg";
import style from "./chat.module.scss";
import ChatPortal from "./chatUi/ChatPortal";

type Props = {
  imageUrl: string;
  onClose: () => void;
};

const ImageLightbox = ({ imageUrl, onClose }: Props) => {
  useEscapeLayer(onClose);

  return (
    <ChatPortal>
      <div className={style.lightbox_overlay} onClick={onClose}>
        <button type="button" className={style.lightbox_close} aria-label={i18n.t("common:ui.close")} onClick={onClose}>
          <Svg type="x" width="24px" height="24px" />
        </button>
        <img
          src={imageUrl}
          alt="Preview"
          className={style.lightbox_image}
          onClick={(e) => e.stopPropagation()}
        />
      </div>
    </ChatPortal>
  );
};

export default ImageLightbox;
