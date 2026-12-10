import React from "react";
import style from "./toggleSwitch.module.scss";

type Props = {
  onChange?: (b: boolean) => void;
  defaultChecked?: boolean;
  checked?: boolean;
  value?: any;
  disabled?: boolean;
  /** 보이는 글자가 없는 스위치의 접근성 이름 */
  ariaLabel?: string;
};

const ToggleSwitch = (props: Props) => {
  const isControlled = props.checked !== undefined;

  return (
    <label className={`${style.switch} ${props.disabled ? style.disabled : ""}`}>
      <input
        type="checkbox"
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
