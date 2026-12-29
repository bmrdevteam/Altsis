/** 사진을 어디서 고를지 묻는 창: 이 기기 또는 자료 드라이브. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import DriveDialog from "../DriveDialog";
import style from "../drive.module.scss";

type Props = { onDevice: () => void; onDrive: () => void; onClose: () => void };

const PictureSource = ({ onDevice, onDrive, onClose }: Props) => {
  const sources = [
    { key: "device", icon: "upload", go: onDevice },
    { key: "drive", icon: "folder", go: onDrive },
  ] as const;
  return (
    <DriveDialog
      title={i18n.t("boards:drive.picture.title")}
      onClose={onClose}
      footer={
        <button type="button" className={style.button} onClick={onClose}>
          {i18n.t("boards:drive.name.cancel")}
        </button>
      }
    >
      <div className={style.sources}>
        {sources.map(({ key, icon, go }) => (
          <button
            key={key}
            type="button"
            className={style.choice}
            onClick={() => {
              onClose();
              go();
            }}
          >
            <Svg type={icon} width="20px" height="20px" />
            <span>
              <strong>{i18n.t(`boards:drive.picture.${key}`)}</strong>
              <small>{i18n.t(`boards:drive.picture.${key}Note`)}</small>
            </span>
          </button>
        ))}
      </div>
    </DriveDialog>
  );
};

export default PictureSource;
