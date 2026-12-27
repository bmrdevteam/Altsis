import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import style from "./ribbon.module.scss";

type Props = {
  /** 아이콘 이름이나 그림 */
  icon: ReactNode;
  label: string;
  onClick: () => void;
  /** 켜고 끄는 도구의 지금 상태 */
  on?: boolean;
  off?: boolean;
  title?: string;
  expanded?: boolean;
};

/** 이름이 보이는 도구. 글자 모양처럼 익숙한 것만 아이콘으로 두고 나머지는 이것을 쓴다. */
const RibbonButton = ({ icon, label, onClick, on, off, title, expanded }: Props) => (
  <button type="button" className={style.named} title={title} aria-pressed={on} aria-expanded={expanded} disabled={off} onClick={onClick}>
    {typeof icon === "string" ? <Svg type={icon} width="18px" height="18px" /> : icon}
    {label}
  </button>
);

export default RibbonButton;
