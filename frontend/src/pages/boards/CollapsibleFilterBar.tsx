import i18n from "i18n";
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import bStyle from "./boards.module.scss";

type PanelProps = {
  open: boolean;
  children: ReactNode;
  /** 새 디자인에서도 한 줄로 펼치지 않고 위아래로 쌓는다 (검색 줄 구조가 다른 필터) */
  stacked?: boolean;
};

type ToggleProps = {
  open: boolean;
  onToggle: () => void;
  className?: string;
  activeClassName?: string;
  iconSize?: string;
};

/**
 * 섹션 헤더에 두는 검색·필터 아이콘. 열려 있으면 강조된다.
 */
export const FilterCollapseToggle = ({
  open,
  onToggle,
  className,
  activeClassName,
  iconSize = "18px",
}: ToggleProps) => {
  const label = open ? i18n.t("boards:misc.filterBar.collapse") : i18n.t("boards:misc.filterBar.open");

  return (
    <button
      type="button"
      className={`${className ?? bStyle.iconBtn} ${
        open ? activeClassName ?? bStyle.iconBtnActive : ""
      }`}
      aria-expanded={open}
      aria-pressed={open}
      title={label}
      aria-label={label}
      onClick={onToggle}
    >
      <Svg type="filter" width={iconSize} height={iconSize} />
    </button>
  );
};

/**
 * 검색+칩 필터 패널. 열림 여부는 헤더 토글이 가진다.
 */
const CollapsibleFilterBar = ({ open, children, stacked }: PanelProps) => {
  if (!open) return null;

  return (
    <div
      className={`${bStyle.activityFilterBlock} ${
        stacked ? bStyle.activityFilterBlockStacked : ""
      }`}
    >
      {children}
    </div>
  );
};

export default CollapsibleFilterBar;
