import { MouseEvent } from "react";
import Svg from "assets/svg/Svg";

/** 단추를 눌러도 문서에서 고른 자리를 잃지 않게 */
export const keepSelection = (event: MouseEvent) => event.preventDefault();

type Props = { label: string; icon: string; onClick: () => void; on?: boolean; off?: boolean };

/** 도구 줄의 그림 단추 */
const SiteButton = ({ label, icon, onClick, on, off }: Props) => (
  <button type="button" title={label} aria-label={label} aria-pressed={on} disabled={off} onMouseDown={keepSelection} onClick={onClick}>
    <Svg type={icon as any} width="18px" height="18px" />
  </button>
);

export default SiteButton;
