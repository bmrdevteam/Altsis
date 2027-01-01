import React, {
  CSSProperties,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import Svg from "../../assets/svg/Svg";
import FloatingPanel from "../floating/FloatingPanel";
import useListKeys from "./useListKeys";
import style from "./select.module.scss";
type Props = {
  options: {
    text: string;
    value: string | number;
  }[];
  style?: CSSProperties;
  ref?: any;
  label?: string;
  /** 보이는 이름(label)이 없는 칸의 접근성 이름 */
  ariaLabel?: string;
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

  const pick = (index: number) => {
    const { value } = props.options[index];
    if (props.onChange && index !== selected) props.onChange(value);
    setSelected(index);
    props.setValue && props.setValue(value);
  };

  const baseId = useId();
  const optionId = (index: number) => `${baseId}-${index}`;
  const { active, onKeyDown } = useListKeys({ open: edit, setOpen: setEdit, count: props.options.length, selected, onPick: pick, optionId });

  const flat = props.appearence === "flat";
  // 칸이 든 상자가 넘침을 가려도 잘리지 않게 목록을 body에 띄운다(#2531). 눌림은 React 트리를 따라 칸까지 올라가 목록이 닫힌다.
  const options = (
    <FloatingPanel
      anchorRef={selectedRef}
      panelRef={optionsRef}
      role="listbox"
      id={`${baseId}-list`}
      gap={flat ? 6 : 0}
      maxHeight={165}
      fitContent
      className={`${style.options} ${flat ? style.flatOptions : ""}`}
      style={{ borderRadius: props.style?.borderRadius }}
    >
        {props.options.map((value, index) => {
          return (
            <div
              id={optionId(index)}
              role="option"
              aria-selected={index === selected}
              data-active={index === active || undefined}
              onClick={() => pick(index)}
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
      // 목록은 body에 떠 있어 창(aria-modal) 밖이다. 이 부품에 딸린 것이라고 알린다. 단추에 딸리면 고른 글이 단추 이름에 한 번 더 들어간다.
      aria-owns={edit ? `${baseId}-list` : undefined}
    >
      {props.label && (
        <label className={style.label} id={`${baseId}-name`}>
          {props.label}
          {props.required && <span className={style.required}>*</span>}
        </label>
      )}
      <div
        ref={selectedRef} // 함수 컴포넌트는 props.ref를 받지 못한다(예전 ref={props.ref}는 늘 비어 있었다)
        className={style.selected}
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={edit}
        aria-activedescendant={edit ? optionId(active) : undefined}
        aria-label={props.label ? undefined : props.ariaLabel && `${props.ariaLabel}: ${props.options[selected]?.text ?? ""}`}
        aria-labelledby={props.label ? `${baseId}-name ${baseId}-value` : undefined}
        onKeyDown={onKeyDown}
        style={{
          minWidth: props.style?.minWidth,
          width: props.style?.width,
          borderRadius: props.style?.borderRadius,
        }}
        onClick={() => {
          setEdit((prev) => !prev);
        }}
      >
        <span className={style.text} id={`${baseId}-value`}>{props.options[selected]?.text}</span>
        <span className={style.icon}>
          <Svg type={edit ? "chevronUp" : "chevronDown"} />
        </span>
        {edit && options}
      </div>
    </div>
  );
};

export default Select;
