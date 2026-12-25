/**
 * 학생 고르기: 칸 하나에 바로 입력하고 목록만 아래로 펼친다.
 * 고른 뒤에는 같은 칸이 이름표가 된다(누르면 다시 찾기, ✕는 비우기).
 */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import FloatingPanel from "components/floating/FloatingPanel";
import { KeyboardEvent, useEffect, useMemo, useRef, useState } from "react";
import { filterStudentOptions, StudentOption } from "./studentSearchOptions";
import style from "./StudentPicker.module.scss";

type Props = {
  options: StudentOption[];
  recent: StudentOption[];
  selected?: StudentOption;
  onSelect: (option: StudentOption) => void;
  onClear: () => void;
  onClearRecent: () => void;
};

const MAX_RESULTS = 30;
const LIST_ID = "docs-student-picker-results";
const optionId = (index: number) => `${LIST_ID}-${index}`;

const StudentPicker = ({ options, recent, selected, onSelect, onClear, onClearRecent }: Props) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const composingRef = useRef(false);

  const filtered = useMemo(() => filterStudentOptions(options, query, MAX_RESULTS), [options, query]);
  const showRecent = !query.trim() && recent.length > 0;
  const items = showRecent ? recent : filtered;
  // 고른 학생이 있으면 이름표, 다시 찾는 동안에는 입력 칸
  const showChip = !!selected && !open;

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  useEffect(() => {
    setActiveIndex(0);
  }, [query, showRecent]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      // 펼친 목록은 body에 떠 있다(FloatingPanel). 목록 안을 누른 것도 안쪽이다.
      if (!containerRef.current?.contains(target) && !panelRef.current?.contains(target)) close();
    };
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  const pick = (option: StudentOption) => {
    onSelect(option);
    close();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing || composingRef.current) return;
    if (e.key === "Escape" || e.key === "Tab") {
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
    e.preventDefault();
    if (!open) {
      setOpen(true);
      return;
    }
    if (items.length === 0) return;
    if (e.key === "Enter") {
      if (items[activeIndex]) pick(items[activeIndex]);
      return;
    }
    const step = e.key === "ArrowDown" ? 1 : -1;
    setActiveIndex((prev) => (prev + step + items.length) % items.length);
  };

  return (
    <div className={style.container} ref={containerRef}>
      {showChip ? (
        <div className={style.chip}>
          <button
            type="button"
            className={style.chipName}
            onClick={() => setOpen(true)}
            aria-label={`${i18n.t("pages:docs.picker.search")}: ${selected.summary}`}
          >
            <b>{selected.label}</b>
            <span>{selected.description}</span>
          </button>
          <button
            type="button"
            className={style.chipClear}
            onClick={onClear}
            aria-label={i18n.t("pages:docs.picker.clear")}
          >
            <Svg type="x" width="16px" height="16px" />
          </button>
        </div>
      ) : (
        <div className={`${style.field} ${open ? style.open : ""}`}>
          <Svg type="search" width="16px" height="16px" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label={i18n.t("pages:docs.picker.search")}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={LIST_ID}
            aria-activedescendant={open && items.length > 0 ? optionId(activeIndex) : undefined}
            autoComplete="off"
            placeholder={i18n.t("pages:docs.picker.hint")}
            value={query}
            onClick={() => setOpen(true)}
            onCompositionStart={() => {
              composingRef.current = true;
            }}
            onCompositionEnd={() => {
              composingRef.current = false;
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
          />
        </div>
      )}

      {open && (
        <FloatingPanel
          anchorRef={containerRef}
          panelRef={panelRef}
          className={style.panel}
          minWidth={280}
          maxWidth={480}
          maxHeight={360}
        >
          {showRecent && (
            <div className={style.recentHeader}>
              <span className={style.recentLabel}>{i18n.t("pages:docs.picker.recent")}</span>
              <button type="button" className={style.clearBtn} onClick={onClearRecent}>
                {i18n.t("pages:docs.picker.clear")}
              </button>
            </div>
          )}
          <div role="listbox" id={LIST_ID} aria-label={i18n.t("pages:docs.student")}>
            {items.map((item, index) => (
              <button
                type="button"
                role="option"
                tabIndex={-1}
                id={optionId(index)}
                key={item.rid}
                aria-selected={activeIndex === index}
                className={`${style.resultItem} ${activeIndex === index ? style.active : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => pick(item)}
              >
                <span className={style.itemLabel}>{item.label}</span>
                {item.description && <span className={style.itemDesc}>{item.description}</span>}
              </button>
            ))}
          </div>
          {items.length === 0 && <div className={style.empty}>{i18n.t("pages:docs.picker.noResults")}</div>}
        </FloatingPanel>
      )}
    </div>
  );
};

export default StudentPicker;
