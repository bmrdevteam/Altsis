import React, {
  CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Svg from "../../assets/svg/Svg";
import FloatingPanel from "../floating/FloatingPanel";
import style from "./select.module.scss";
type Props = {
  options: {
    text: string;
    value: string | number;
  }[];
  style?: CSSProperties;
  ref?: any;
  label?: string;
  required?: boolean;

  defaultSelectedIndex?: number;
  defaultSelectedValue?: number | string;
  selectedValue?: string | number;

  setValue?: any;
  onChange?: any;
  appearence?: "flat";

  onEdit?: any;

  className?: string;
};

/**
 *
 *
 *
 * @param options
 * @param style
 * @param ref
 * @param label
 * @param required
 * @param defaultSelected
 * @param setValue
 * @param onchange
 * @param appearence
 *
 * @returns
 *
 * @example <Select options={[{text:"",value:""},{text:"",value:""}]}/>
 */

const Select = (props: Props) => {
  const [selected, setSelected] = useState<number>(() => {
    const target = props.selectedValue ?? props.defaultSelectedValue;
    if (target !== undefined && target !== "") {
      const idx = props.options?.findIndex(
        (e) => String(e.value) === String(target)
      );
      if (idx !== undefined && idx !== -1) return idx;
    }
    if (props.defaultSelectedIndex) return props.defaultSelectedIndex;
    return 0;
  });

  const [edit, setEdit] = useState<boolean>(false);
  const selectRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLDivElement>(null);
  const optionsRef = useRef<HTMLDivElement | null>(null);

  // 펼친 목록은 body에 떠 있으므로(FloatingPanel) 목록 안을 누른 것도 안쪽으로 본다.
  function handleMousedown(e: MouseEvent) {
    const target = e.target as Node;
    if (selectRef.current?.contains(target) || optionsRef.current?.contains(target)) return;
    setEdit(false);
  }
  useEffect(() => {
    document.addEventListener("mousedown", handleMousedown);
    props.setValue && props.setValue(props.options[selected]?.value);

    return () => {
      document.removeEventListener("mousedown", handleMousedown);
    };
  }, []);

  useEffect(() => {
    if (props.selectedValue === undefined || props.selectedValue === "") return;
    const idx = props.options.findIndex(
      (val) => String(val.value) === String(props.selectedValue)
    );
    if (idx !== -1) setSelected((prev) => (prev === idx ? prev : idx));
  }, [props.selectedValue, props.options]);

  useEffect(() => {
    if (props.onEdit) {
      props.onEdit(edit);
    }
  }, [edit]);

  // useEffect(() => {
  //   if (selected >= 0 && typeof selected === "number") {
  //     props.onChange?.(props.options[selected].value);
  //   }
  // }, [selected]);

  const flat = props.appearence === "flat";
  // 칸이 든 상자가 넘침을 가려도 잘리지 않게 목록을 body에 띄운다(#2531). 눌림은 React 트리를 따라 칸까지 올라가 목록이 닫힌다.
  const options = (
    <FloatingPanel
      anchorRef={selectedRef}
      panelRef={optionsRef}
      gap={flat ? 6 : 0}
      maxHeight={165}
      className={`${style.options} ${flat ? style.flatOptions : ""}`}
      style={{ borderRadius: props.style?.borderRadius }}
    >
        {props.options.map((value, index) => {
          return (
            <div
              onClick={() => {
                if (props.onChange && index !== selected) {
                  props.onChange(value.value);
                }
                setSelected(index);
                props.setValue && props.setValue(props.options[index].value);
              }}
              data-value={value?.value}
              className={style.option}
              key={index}
            >
              {value?.text}
            </div>
          );
        })}
    </FloatingPanel>
  );
  return (
    <div
      ref={selectRef}
      className={`${style.select} ${props.appearence === "flat" && style.flat} ${props.className ? props.className: ''}`}
      style={props.style}
    >
      {props.label && (
        <label className={style.label}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <div
        ref={selectedRef} // 함수 컴포넌트는 props.ref를 받지 못한다(예전 ref={props.ref}는 늘 비어 있었다)
        className={style.selected}
        style={{
          minWidth: props.style?.minWidth,
          width: props.style?.width,
          borderRadius: props.style?.borderRadius,
        }}
        onClick={() => {
          setEdit((prev) => !prev);
        }}
      >
        <span className={style.text}>{props.options[selected]?.text}</span>
        <span className={style.icon}>
          <Svg type={edit ? "chevronUp" : "chevronDown"} />
        </span>
        {edit && options}
      </div>
    </div>
  );
};

export default Select;
