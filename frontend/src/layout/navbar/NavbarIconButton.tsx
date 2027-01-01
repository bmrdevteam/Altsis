import Svg from "assets/svg/Svg";
import style from "./navbar.module.scss";

type Props = {
  icon: "notification" | "chat";
  /** 단추의 이름. 마우스를 올렸을 때와 화면 읽기 프로그램이 함께 쓴다 */
  label: string;
  /** 안 읽은 수. 0이면 숫자를 띄우지 않는다 */
  count: number;
  open: boolean;
  onClick: () => void;
};

/** 상단바의 알림·메시지 단추 */
const NavbarIconButton = ({ icon, label, count, open, onClick }: Props) => (
  <button
    type="button"
    className={`${style.icon} ${count > 0 ? style.active : ""}`}
    onClick={onClick}
    title={label}
    aria-label={count > 0 ? `${label} ${count}` : label}
    aria-haspopup="dialog"
    aria-expanded={open}
    data-count={count > 0 ? count : ""}
  >
    <Svg type={icon} width="20px" height="20px" />
  </button>
);

export default NavbarIconButton;
