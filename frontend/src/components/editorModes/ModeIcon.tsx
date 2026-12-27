import Svg from "assets/svg/Svg";
import { isSourceMode } from "./editorModes";
import { docIcon } from "./sources";
import style from "./editorModes.module.scss";

type Props = { /** 문서의 docSource.mode. 비었으면 글이 원본인 문서 */ mode?: string; size?: "small" | "large" };

/** 형태마다 색이 다른 아이콘. 목록·새 문서 메뉴·쓰기 화면이 같은 것을 쓴다. */
const ModeIcon = ({ mode, size = "small" }: Props) => {
  const pixels = size === "large" ? "22px" : "18px";
  return (
    <span className={style.modeIcon} data-mode={isSourceMode(mode) ? mode : "document"} data-size={size} aria-hidden>
      <Svg type={docIcon(mode)} width={pixels} height={pixels} />
    </span>
  );
};

export default ModeIcon;
