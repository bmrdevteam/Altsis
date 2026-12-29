import { useState } from "react";
import Svg from "assets/svg/Svg";
import ColorDropdown from "components/markdown/ColorDropdown";
import style from "./ribbon.module.scss";

type Props = {
  icon: string;
  label: string;
  value?: string;
  /** 「없음」을 고르면 null */
  onSelect: (color: string | null) => void;
  off?: boolean;
};

/** 색을 고르는 도구 */
const RibbonColor = ({ icon, label, value, onSelect, off }: Props) => {
  const [open, setOpen] = useState(false);
  return (
    <span className={style.popup}>
      <button type="button" title={label} aria-label={label} aria-expanded={open} disabled={off} onClick={() => setOpen(!open)}>
        <Svg type={icon} width="18px" height="18px" />
      </button>
      {open && <ColorDropdown currentColor={value} onSelect={onSelect} onClose={() => setOpen(false)} />}
    </span>
  );
};

export default RibbonColor;
