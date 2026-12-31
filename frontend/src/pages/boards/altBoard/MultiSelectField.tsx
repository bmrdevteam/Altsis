import i18n from "i18n";
import { useMemo, useState } from "react";
import FormIcon from "./FormIcon";
import SeatBadge, { type TSeat } from "./SeatBadge";
import style from "./altBoard.module.scss";
import {
  filterOptionIndices,
  isAllVisibleSelected,
  toggleSelectAllVisible,
  type TCheckFilter,
} from "./multiSelectOptions";

type Props = {
  fieldId: string;
  options: string[];
  selected: string[];
  /** 신청 방식에 묶인 문항이면 보기마다의 자리. 마감된 보기는 새로 고를 수 없다. */
  seats?: Record<string, TSeat>;
  disabled?: boolean;
  /** 보기만 펼쳐 보인다(퀴즈): 접기·찾기·전체 선택 없이. 보기가 적으면 늘 이렇게 보인다. */
  plain?: boolean;
  onChange: (next: string[]) => void;
};

/** 보기가 이만큼 이하면 접지 않고 다 펼쳐 보인다(#2651) */
const FEW_OPTIONS = 5;

const CHECK_FILTERS: TCheckFilter[] = ["all", "checked", "unchecked"];

const emptyListMessage = (
  optionsLength: number,
  checkFilter: TCheckFilter
): string => {
  if (optionsLength === 0) return i18n.t("forms:multi.noOptions");
  if (checkFilter === "checked") return i18n.t("forms:multi.noneChecked");
  if (checkFilter === "unchecked") return i18n.t("forms:multi.noneUnchecked");
  return i18n.t("forms:multi.noResults");
};

const MultiSelectField = ({
  fieldId,
  options,
  selected,
  seats = {},
  disabled = false,
  plain: alwaysPlain = false,
  onChange,
}: Props) => {
  const plain = alwaysPlain || options.length <= FEW_OPTIONS;
  const [query, setQuery] = useState("");
  const [folded, setFolded] = useState(true);
  const collapsed = folded && !plain;
  const [checkFilter, setCheckFilter] = useState<TCheckFilter>("all");

  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const checkedCount = useMemo(
    () => options.filter((opt) => selectedSet.has(opt)).length,
    [options, selectedSet]
  );
  const uncheckedCount = Math.max(0, options.length - checkedCount);

  const filterCounts: Record<TCheckFilter, number> = {
    all: options.length,
    checked: checkedCount,
    unchecked: uncheckedCount,
  };

  const filteredIndices = useMemo(
    () => filterOptionIndices(options, query, checkFilter, selected),
    [options, query, checkFilter, selected]
  );
  const isFull = (option: string) => seats[option]?.left === 0;
  const visibleOptions = filteredIndices.map((i) => options[i]).filter((option) => !isFull(option) || selectedSet.has(option));
  const allVisibleSelected = isAllVisibleSelected(selected, visibleOptions);
  const narrowed = query.trim().length > 0 || checkFilter !== "all";

  return (
    <div className={style.multiSelectField}>
      {!plain && (
        <div className={style.multiSelectHeader}>
          <button
            type="button"
            className={style.multiSelectCollapseBtn}
            aria-expanded={!collapsed}
            aria-controls={`multiselect-list-${fieldId}`}
            onClick={() => setFolded((v) => !v)}
          >
            <FormIcon name={collapsed ? "expand_more" : "expand_less"} size={24} />
            <span aria-live="polite">
              {i18n.t("forms:multi.checked", { n: checkedCount })}
              <span className={style.multiSelectHeaderTotal}>
                {" "}
                {i18n.t("forms:multi.ofTotal", { n: options.length })}
              </span>
            </span>
          </button>
          <div
            className={style.multiSelectChipRow}
            role="group"
            aria-label={i18n.t("forms:multi.filterAria")}
          >
            {CHECK_FILTERS.map((id) => {
              const active = checkFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`${style.multiSelectChip}${
                    active ? ` ${style.multiSelectChipActive}` : ""
                  }`}
                  aria-pressed={active}
                  onClick={() => setCheckFilter(id)}
                >
                  {i18n.t(`forms:multi.filter.${id}`)}
                  <span className={style.multiSelectChipCount}>
                    {filterCounts[id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!collapsed && (
        <div id={`multiselect-list-${fieldId}`}>
          {!plain && (
            <>
              <input
                className={style.multiSelectSearch}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={i18n.t("forms:multi.search")}
                aria-label={i18n.t("forms:multi.searchAria")}
                autoComplete="off"
              />
              <div className={style.multiSelectToolbar}>
                <label className={style.multiSelectSelectAll}>
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={() =>
                      !disabled &&
                      onChange(toggleSelectAllVisible(selected, visibleOptions))
                    }
                    disabled={disabled || visibleOptions.length === 0}
                    aria-label={
                      narrowed
                        ? i18n.t("forms:multi.selectVisible", {
                            n: visibleOptions.length,
                          })
                        : i18n.t("forms:multi.selectAll", { n: options.length })
                    }
                  />
                  <span>
                    {narrowed
                      ? i18n.t("forms:multi.selectVisible", {
                          n: visibleOptions.length,
                        })
                      : i18n.t("forms:multi.selectAll", { n: options.length })}
                  </span>
                </label>
              </div>
            </>
          )}
          {filteredIndices.length === 0 ? (
            <div className={style.multiSelectEmpty}>
              {emptyListMessage(options.length, checkFilter)}
            </div>
          ) : (
            filteredIndices.map((i) => {
              const opt = options[i];
              return (
                <label key={`${fieldId}-${i}`} className={style.choiceOption}>
                  <input
                    type="checkbox"
                    checked={selectedSet.has(opt)}
                    onChange={(e) => {
                      if (disabled) return;
                      if (e.target.checked) {
                        if (selectedSet.has(opt)) return;
                        onChange([...selected, opt]);
                      } else {
                        onChange(selected.filter((s) => s !== opt));
                      }
                    }}
                    disabled={
                      disabled || (isFull(opt) && !selectedSet.has(opt))
                    }
                  />
                  {opt}
                  {seats[opt] && <SeatBadge {...seats[opt]} />}
                </label>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default MultiSelectField;
