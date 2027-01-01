import React from "react";
import style from "./toggleSwitch.module.scss";

type Props = {
  onChange?: (b: boolean) => void;
  defaultChecked?: boolean;
  checked?: boolean;
  value?: any;
  disabled?: boolean;
  /** 접근성 이름. 스위치에는 글자가 없으므로 옆에 보이는 이름을 그대로 준다 */
  ariaLabel: string;
  /** 손가락으로 누르기 좋은 큰 모양(관리 화면의 줄) */
  large?: boolean;
};

const ToggleSwitch = (props: Props) => {
  const isControlled = props.checked !== undefined;

  return (
    <label className={`${style.switch} ${props.large ? style.large : ""} ${props.disabled ? style.disabled : ""}`}>
      <input
        type="checkbox"
        role="switch"
        value={props.value}
        disabled={props.disabled}
        aria-label={props.ariaLabel}
        onChange={(e) => {
          props.onChange && props.onChange(e.target.checked);
        }}
        {...(isControlled
          ? { checked: props.checked }
          : { defaultChecked: props.defaultChecked })}
      />
      <span className={style.slider}></span>
    </label>
  );
};

export default ToggleSwitch;
