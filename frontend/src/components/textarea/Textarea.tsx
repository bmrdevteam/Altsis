import React from "react";
import style from "./textarea.module.scss";
type Props = {
  defaultValue?: string;
  /** 주면 화면이 값을 쥔다(등록 뒤 비우기 등). 없으면 예전처럼 defaultValue로 처음 값만 넣는다. */
  value?: string;
  placeholder?: string;
  label?: string;
  required?: boolean;
  disabled?: boolean;
  onChange?: any;
  onKeyDown?: any;
  ref?: any;
  style?: any;
  textareaStyle?: "flat";
  rows?: number;
};

const Textarea = (props: Props) => {
  return (
    <div className={`${style.textarea_container} ${style.flat}`}>
      {props.label && (
        <label className={style.label}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <textarea
        ref={props.ref}
        className={style.textarea}
        {...(props.value !== undefined ? { value: props.value } : { defaultValue: props.defaultValue })}
        placeholder={props.placeholder}
        onChange={props.onChange}
        required={props.required}
        disabled={props.disabled}
        onKeyDown={props.onKeyDown}
        style={props.style}
        rows={props.rows || 3}
      />
    </div>
  );
};

export default Textarea;
