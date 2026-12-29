import { FORM_ICON_PATHS, type FormIconName } from "./formIcons";

type Props = {
  name: FormIconName;
  /** 그림 한 변의 크기(px) */
  size?: number;
};

/** 활동 양식의 그림 하나. 색은 놓인 자리의 글자색을 따르고, 뜻은 옆의 글이나 단추 이름이 말하므로 읽어 주지 않는다. */
const FormIcon = ({ name, size = 20 }: Props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 -960 960 960"
    width={size}
    height={size}
    style={{ minWidth: size, minHeight: size, fill: "currentColor" }}
    aria-hidden
    focusable="false"
  >
    <path d={FORM_ICON_PATHS[name]} />
  </svg>
);

export default FormIcon;
