import React, { CSSProperties, useId } from "react";
import { canAutoFocusInput } from "utils/touchInput";
import style from "./input.module.scss";
type Props = {
  defaultValue?: string;
  value?: string;
  placeholder?: string;
  label?: string;
  /** 보이는 label이 없을 때의 접근성 이름 */
  ariaLabel?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  onChange?: any;
  onKeyDown?: any;
  /** 휴대폰 키보드의 Enter 자리에 보일 이름 */
  enterKeyHint?: "enter" | "done" | "go" | "next" | "search" | "send";
  /** 브라우저·비밀번호 관리자가 칸을 알아보는 이름(username, current-password …) */
  autoComplete?: string;
  /** 그려질 때 커서를 둔다(손가락으로 쓰는 기기에서는 키보드가 올라와 하지 않는다) */
  autoFocus?: boolean;
  invalid?: boolean;
  ref?: any;
  style?: CSSProperties;
  appearence?: "flat";
};

const Input = (props: Props) => {
  const id = useId();
  return (
    <div
      className={`${style.input_container} ${
        props.appearence === "flat" && style.flat
      }`}
    >
      {props.label && (
        <label className={style.label} htmlFor={id}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <input
        id={id}
        aria-label={props.ariaLabel}
        autoComplete={props.autoComplete}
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
        autoFocus={props.autoFocus && canAutoFocusInput()}
        style={props.style}
      />
    </div>
  );
};

export default Input;
