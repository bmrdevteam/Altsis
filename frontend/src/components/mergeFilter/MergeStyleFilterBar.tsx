import i18n from "i18n";
import useOutsideClick from "hooks/useOutsideClick";
import Svg from "assets/svg/Svg";
import DateRangeFilterDropdown, {
  DateRange,
} from "components/dateRangeFilter/DateRangeFilterDropdown";
import style from "./mergeFilter.module.scss";

export type MergeFilterField = {
  key: string;
  label: string;
  type?: string;
};

type Props = {
  keyword: string;
  onKeywordChange: (value: string) => void;
  keywordPlaceholder?: string;
  textFilters: Record<string, string>;
  onTextFilterChange: (key: string, value: string) => void;
  dateFilters: Record<string, DateRange>;
  onDateFilterChange: (key: string, range: DateRange) => void;
  fields: MergeFilterField[];
  respondentFilterKey?: string;
  showRespondentFilter?: boolean;
  onClear: () => void;
};

const MergeStyleFilterBar = ({
  keyword,
  onKeywordChange,
  keywordPlaceholder = i18n.t("common:ui.merge.keyword"),
  textFilters,
  onTextFilterChange,
  dateFilters,
  onDateFilterChange,
  fields,
  respondentFilterKey = "_respondentName",
  showRespondentFilter = true,
  onClear,
}: Props) => {
  const filterMenu = useOutsideClick();

  const hasDetailFilters =
    Object.values(textFilters).some((v) => v) ||
    Object.values(dateFilters).some((r) => r.from || r.to);

  const hasAnyFilter = !!keyword.trim() || hasDetailFilters;

  return (
    <div className={style.mergeSearchBar} ref={filterMenu.RefObject}>
      <div className={style.mergeSearchInputWrap}>
        <span className={style.mergeSearchIcon}>
          <Svg type="search" width="18px" height="18px" />
        </span>
        <input
          className={style.mergeSearchInput}
          type="search"
          aria-label={i18n.t("common:ui.merge.keyword")}
          placeholder={keywordPlaceholder}
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
        />
      </div>
      <button
        type="button"
        className={`${style.mergeFilterBtn} ${
          filterMenu.active || hasDetailFilters
            ? style.mergeFilterBtnActive
            : ""
        }`}
        title={i18n.t("common:ui.merge.detail")}
        aria-label={i18n.t("common:ui.merge.detail")}
        aria-expanded={filterMenu.active}
        onClick={() => filterMenu.setActive(!filterMenu.active)}
      >
        {/* 깔때기는 이 줄을 여닫는 단추(FilterCollapseToggle)의 그림이라 다른 그림을 쓴다 */}
        <Svg type="tune" width="18px" height="18px" />
      </button>
      {filterMenu.active && (
        <div className={style.mergeFilterPanel}>
          <div className={style.mergeFilterPanelHeader}>
            <span>{i18n.t("common:ui.merge.detail")}</span>
            {hasAnyFilter && (
              <button
                type="button"
                className={style.mergeFilterReset}
                onClick={onClear}
              >
                {i18n.t("common:ui.merge.reset")}
              </button>
            )}
          </div>
          {showRespondentFilter && (
            <div className={style.mergeFilterRow}>
              <label className={style.mergeFilterLabel}>{i18n.t("common:ui.merge.respondent")}</label>
              <input
                className={style.mergeFilterFieldInput}
                placeholder={i18n.t("common:ui.merge.search")}
                value={textFilters[respondentFilterKey] || ""}
                onChange={(e) =>
                  onTextFilterChange(respondentFilterKey, e.target.value)
                }
              />
            </div>
          )}
          {fields.map((field) => (
            <div key={field.key} className={style.mergeFilterRow}>
              <label className={style.mergeFilterLabel}>{field.label}</label>
              {field.type === "date" || field.type === "multiDate" ? (
                <DateRangeFilterDropdown
                  compact
                  value={dateFilters[field.key] || { from: "", to: "" }}
                  onChange={(range) => onDateFilterChange(field.key, range)}
                  placeholder={i18n.t("common:ui.merge.date")}
                />
              ) : (
                <input
                  className={style.mergeFilterFieldInput}
                  placeholder={i18n.t("common:ui.merge.search")}
                  value={textFilters[field.key] || ""}
                  onChange={(e) =>
                    onTextFilterChange(field.key, e.target.value)
                  }
                />
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MergeStyleFilterBar;
