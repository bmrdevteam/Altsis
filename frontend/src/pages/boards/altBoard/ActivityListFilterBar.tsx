import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import CollapsibleFilterBar from "../CollapsibleFilterBar";
import bStyle from "../boards.module.scss";
import {
  ACTIVITY_CHIP_VISUAL,
  activityChipLabel,
  TActivityChipKey,
} from "./activityStatusVisual";

/** 배타 칩: 전체("") | 할 일 | 활동 상태 */
export type TActivityViewFilter =
  | ""
  | "todo"
  | "open"
  | "submitted"
  | "closed"
  | "scheduled"
  | "draft"
  | "direct";

export type TActivityViewCounts = Record<
  Exclude<TActivityViewFilter, "">,
  number
>;

export type TActivityListSort =
  | "default"
  | "title"
  | "updatedAt"
  | "createdAt"
  | "closeAt"
  | "openAt";

/** 정렬 기준. 이름은 사전(boards:activity.sort.<value>)에서 찾는다. */
export const ACTIVITY_LIST_SORTS: TActivityListSort[] = [
  "default",
  "title",
  "updatedAt",
  "createdAt",
  "closeAt",
  "openAt",
];

const CHIP_TONE_CLASS: Record<string, string> = {
  All: bStyle.filterChipToneAll,
  Approval: bStyle.filterChipToneApproval,
  Optional: bStyle.filterChipToneOptional,
  Submitted: bStyle.filterChipToneSubmitted,
  Closed: bStyle.filterChipToneClosed,
  Scheduled: bStyle.filterChipToneScheduled,
  Draft: bStyle.filterChipToneDraft,
  Direct: bStyle.filterChipToneDirect,
};

const CHIP_ORDER: Exclude<TActivityChipKey, "all">[] = [
  "todo",
  "open",
  "submitted",
  "closed",
  "scheduled",
  "draft",
  "direct",
];

type Props = {
  keyword: string;
  onKeywordChange: (value: string) => void;
  sortBy: TActivityListSort;
  onSortByChange: (value: TActivityListSort) => void;
  viewFilter: TActivityViewFilter;
  onViewFilterChange: (value: TActivityViewFilter) => void;
  counts: TActivityViewCounts;
  onClear: () => void;
  open: boolean;
};

const ChipIcon = ({ type }: { type: string }) => (
  <span className={bStyle.filterChipIcon} aria-hidden>
    <Svg type={type} width="12px" height="12px" />
  </span>
);

const ActivityListFilterBar = ({
  keyword,
  onKeywordChange,
  sortBy,
  onSortByChange,
  viewFilter,
  onViewFilterChange,
  counts,
  onClear,
  open,
}: Props) => {
  const { t } = useTranslation("boards");
  const hasAnyFilter = !!keyword.trim() || !!viewFilter;
  const allChip = ACTIVITY_CHIP_VISUAL.all;

  return (
    <CollapsibleFilterBar open={open}>
      <div className={mergeStyle.mergeSearchBar}>
        <div className={mergeStyle.mergeSearchInputWrap}>
          <span className={mergeStyle.mergeSearchIcon}>
            <Svg type="search" width="18px" height="18px" />
          </span>
          <input
            className={mergeStyle.mergeSearchInput}
            type="search"
            placeholder={t("activity.searchPlaceholder")}
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
          />
        </div>
        <label className={bStyle.sortSelectWrap}>
          <span className={bStyle.sortSelectLabel}>{t("filter.sortLabel")}</span>
          <select
            className={bStyle.sortSelect}
            value={sortBy}
            onChange={(e) =>
              onSortByChange(e.target.value as TActivityListSort)
            }
            aria-label={t("activity.sortAria")}
          >
            {ACTIVITY_LIST_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(`activity.sort.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={bStyle.filterChipRow}
        role="radiogroup"
        aria-label={t("activity.viewAria")}
      >
        <button
          type="button"
          className={`${bStyle.filterChip} ${CHIP_TONE_CLASS[allChip.tone]} ${
            viewFilter === "" ? bStyle.filterChipActive : ""
          }`}
          aria-pressed={viewFilter === ""}
          onClick={() => onViewFilterChange("")}
        >
          <ChipIcon type={allChip.icon} />
          {activityChipLabel("all")}
        </button>
        {CHIP_ORDER.map((value) => {
          const chip = ACTIVITY_CHIP_VISUAL[value];
          const count = counts[value] || 0;
          if (count <= 0) return null;
          const active = viewFilter === value;
          return (
            <button
              key={value}
              type="button"
              className={`${bStyle.filterChip} ${CHIP_TONE_CLASS[chip.tone]} ${
                active ? bStyle.filterChipActive : ""
              } ${value === "todo" ? bStyle.filterChipTodo : ""}`}
              aria-pressed={active}
              onClick={() => onViewFilterChange(value)}
            >
              <ChipIcon type={chip.icon} />
              {activityChipLabel(value)} {count}
            </button>
          );
        })}
        {hasAnyFilter && (
          <button
            type="button"
            className={bStyle.filterChipReset}
            onClick={onClear}
          >
            {t("filter.reset")}
          </button>
        )}
      </div>
    </CollapsibleFilterBar>
  );
};

export default ActivityListFilterBar;
