import React, { CSSProperties } from "react";
import style from "./input.module.scss";
type Props = {
  defaultValue?: string;
  value?: string;
  placeholder?: string;
  label?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  onChange?: any;
  onKeyDown?: any;
  /** 휴대폰 키보드의 Enter 자리에 보일 이름 */
  enterKeyHint?: "enter" | "done" | "go" | "next" | "search" | "send";
  invalid?: boolean;
  ref?: any;
  style?: CSSProperties;
  appearence?: "flat";
};

const Input = (props: Props) => {
  return (
    <div
      className={`${style.input_container} ${
        props.appearence === "flat" && style.flat
      }`}
    >
      {props.label && (
        <label className={style.label}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <input
        ref={props.ref}
        type={props.type ? props.type : "text"}
        className={`${style.input} ${props.invalid && style.invalid}`}
        defaultValue={props.defaultValue}
        value={props.value}
        placeholder={props.placeholder}
        onChange={props.onChange}
        required={props.required}
        disabled={props.disabled}
        onKeyDown={props.onKeyDown}
        enterKeyHint={props.enterKeyHint}
        style={props.style}
      />
    </div>
  );
};

export default Input;
