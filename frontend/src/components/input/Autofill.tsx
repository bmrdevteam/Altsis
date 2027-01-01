import React, { useEffect, useId, useRef, useState } from "react";
import style from "./autoFill.module.scss";

type Option = {
  text: string;
  value: string | number;
};

type Props = {
  options: Option[];
  style?: any;
  ref?: any;
  label?: string;
  required?: boolean;
  defaultValue?: any;
  placeholder?: string;
  setValue?: any;
  setState?: React.Dispatch<React.SetStateAction<any>>;
  appearence?: "flat";
  /** 목록을 띄우지 않고 칸 아래 자리에 넣는다. 넘친 곳을 자르는 창 안에서 쓴다(#2706: 찾은 사람이 창 아래에 가려 보이지 않음). */
  inline?: boolean;
  resetOnClick?: boolean;
  onChange?: (value: string | number) => void;
  /** 고른 것과 다른 글을 쓰기 시작했다. 고른 값을 들고 있는 화면은 여기서 비운다(칸의 글과 다른 사람이 추가되던 것). */
  onClear?: () => void;
  onEdit?: any;
};

const Autofill = (props: Props) => {
  const id = useId();
  const [inputValue, setInputValue] = useState<string>(() => {
    if (props.defaultValue) {
      const defaultOption = props.options.find(
        (val) =>
          val.value && val.value.toString() === props.defaultValue?.toString()
      );
      return defaultOption ? defaultOption.text : "";
    }
    return "";
  });
  const [valid, setValid] = useState(true);
  const [edit, setEdit] = useState(false);
  /** 지금 고른 것의 이름. 고르지 않고 칸을 떠나면 이 글로 돌아와, 보이는 글이 늘 고른 값이다 */
  const chosen = useRef(inputValue);
  const selectRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const editRef = useRef(edit);
  editRef.current = edit;
  const composingRef = useRef(false);

  const leave = () => {
    setEdit(false);
    setInputValue(chosen.current);
    setValid(true);
  };

  function handleMousedown(e: MouseEvent) {
    // 이 칸을 쓰던 중일 때만 되돌린다
    if (selectRef.current && !selectRef.current.contains(e.target as Node) && editRef.current) {
      leave();
    }
  }

  useEffect(() => {
    document.addEventListener("mousedown", handleMousedown);
    return () => {
      document.removeEventListener("mousedown", handleMousedown);
    };
  }, []);

  useEffect(() => {
    if (props.onEdit) {
      props.onEdit(edit);
    }
  }, [edit]);

  const getFilteredOptions = (currentValue: string) => {
    return props.options.filter((val: Option) => {
      if (currentValue === "") return true;
      return (
        !!val.text &&
        val.text.toLowerCase().includes(currentValue.toLowerCase())
      );
    });
  };

  const applyOption = (option: Option) => {
    // 한글 IME 조합 중 확정 글자가 뒤에 붙지 않도록 blur 후 값 설정
    inputRef.current?.blur();
    composingRef.current = false;
    // resetOnClick: 목록에 추가 후 검색창을 비움
    chosen.current = props.resetOnClick ? "" : option.text;
    setInputValue(chosen.current);
    props.onChange?.(option.value);
    props.setState?.(option.value);
    setEdit(false);
    setValid(true);
  };

  const showOptions = edit && (valid || inputValue !== "");
  const filteredOptions = getFilteredOptions(inputValue);

  return (
    <div
      style={props.style}
      className={`${style.input_container} ${
        props.appearence === "flat" && style.flat
      }`}
      ref={selectRef}
    >
      {props.label && (
        <label className={style.label} htmlFor={id}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <input
        id={id}
        ref={inputRef}
        style={{
          borderRadius: props.style?.borderRadius,
          borderColor: !valid
            ? "var(--alert-c1)"
            : "var(--border-default-color)",
        }}
        placeholder={props.placeholder}
        type="text"
        value={inputValue}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onChange={(e) => {
          setInputValue(e.target.value);
          const filtered = getFilteredOptions(e.target.value);

          if (filtered.length === 0) {
            setValid(false);
          } else {
            setValid(true);
          }
          const o = props.options.filter(
            (val: Option) =>
              !!val.text &&
              val.text.toLowerCase() === e.target.value.toLowerCase()
          );
          if (e.target.value !== "" && o.length > 0) {
            chosen.current = o[0].text;
            props.onChange?.(o[0].value);
          } else if (props.onClear) {
            chosen.current = "";
            props.onClear();
          }

          if (props.required && e.target.value === "") {
            setValid(false);
          }
        }}
        onKeyDown={(e) => {
          // 한글 IME 조합 중 Enter/Tab은 조합 확정용 — 자동완성 확정하지 않음
          if (e.nativeEvent.isComposing || composingRef.current) {
            return;
          }
          if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            const options = getFilteredOptions(inputValue);
            if (options.length > 0) {
              applyOption(options[0]);
            } else {
              leave();
            }
          }
        }}
        className={style.input}
        onFocus={() => {
          setEdit(true);
          setInputValue("");
        }}
      />

      {showOptions && (
        <div
          className={`${style.options} ${props.inline ? style.optionsInline : ""}`}
          style={{
            borderTop: "none",
            borderRadius: props.style?.borderRadius,
          }}
        >
          {filteredOptions.map((value, index) => (
            <div
              key={`${value.value}_${index}`}
              // mousedown + preventDefault: click 전에 포커스를 빼 IME 잔여 입력 방지
              onMouseDown={(e) => {
                e.preventDefault();
                applyOption(value);
              }}
              className={style.option}
            >
              {value.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Autofill;
