import Svg from "assets/svg/Svg";

type Props = {
  icon: string;
  /** 단추의 이름. 글자가 없는 단추라 마우스를 올렸을 때와 화면 읽기 프로그램이 이것을 쓴다 */
  label: string;
  onClick: () => void;
  className?: string;
  size?: string;
};

/** 아이콘만 있는 테두리 단추(인쇄·설정). 모양은 global.scss의 .btn */
const IconButton = ({ icon, label, onClick, className, size }: Props) => (
  <button
    type="button"
    className={`btn ${className ?? ""}`.trim()}
    onClick={onClick}
    title={label}
    aria-label={label}
  >
    <Svg type={icon} width={size} height={size} />
  </button>
);

export default IconButton;
