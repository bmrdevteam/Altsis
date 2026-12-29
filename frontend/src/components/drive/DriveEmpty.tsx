/** 비었거나 열 수 없을 때의 안내. */
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import style from "./drive.module.scss";

type Props = { icon?: string; title: string; desc?: string; children?: ReactNode };

const DriveEmpty = ({ icon = "folder", title, desc, children }: Props) => (
  <div className={style.empty} role="status">
    <Svg type={icon} width="40px" height="40px" />
    <strong>{title}</strong>
    {desc && <p>{desc}</p>}
    {children}
  </div>
);

export default DriveEmpty;
