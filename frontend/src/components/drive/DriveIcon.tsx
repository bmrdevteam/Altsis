/** 폴더·파일 종류의 그림. 파일의 색은 받은 파일 목록과 같다(materialTones). */
import Svg from "assets/svg/Svg";
import { KIND_TONES } from "components/material/materialTones";
import { FILE_ICON } from "components/material/materialView";
import { TDriveItem } from "types/drive";
import { iconOfExt } from "./driveKinds";
import style from "./drive.module.scss";

type Props = { item: Pick<TDriveItem, "kind" | "fileType" | "ext">; size?: number };

const DriveIcon = ({ item, size = 36 }: Props) => {
  const type = item.fileType ?? "other";
  const icon = item.kind === "folder" ? "folder" : iconOfExt(item.ext) ?? FILE_ICON[type];
  const tone = item.kind === "folder" ? style.folderTone : KIND_TONES[type];
  return (
    <span className={`${style.icon} ${tone}`} style={{ width: size, height: size }} aria-hidden>
      {icon ? <Svg type={icon} width="20px" height="20px" /> : "PDF"}
    </span>
  );
};

export default DriveIcon;
