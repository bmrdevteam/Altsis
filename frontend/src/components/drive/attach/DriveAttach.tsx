/** 「자료에서 첨부」 단추. 자료 드라이브를 켠 학원에서만 보인다. */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import type { TAttachWish } from "./AttachDialog";
import useDriveAttach from "./useDriveAttach";
import style from "./driveAttach.module.scss";

type Props = TAttachWish & {
  /** 없으면 작은 글 단추 */
  className?: string;
  /** 그림만 있는 단추(채팅 입력 줄) */
  iconOnly?: boolean;
};

const DriveAttach = ({ className = style.button, iconOnly, ...wish }: Props) => {
  const { open, layer } = useDriveAttach(wish);
  if (!open) return null;
  const label = i18n.t("boards:drive.attach.title");
  return (
    <>
      <button type="button" className={className} title={iconOnly ? label : undefined} aria-label={iconOnly ? label : undefined} onClick={open}>
        <Svg type="folder" width={iconOnly ? "20px" : "16px"} height={iconOnly ? "20px" : "16px"} />
        {!iconOnly && <span>{label}</span>}
      </button>
      {layer}
    </>
  );
};

export default DriveAttach;
