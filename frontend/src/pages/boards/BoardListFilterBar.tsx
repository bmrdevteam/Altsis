import { BOARD_LIST_SORTS } from "./boardListSort";
import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { TBoardLinkFilter, TBoardScope, TBoardType } from "types/board";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import CollapsibleFilterBar from "./CollapsibleFilterBar";
import bStyle from "./boards.module.scss";

export type TBoardScopeFilter = "" | TBoardScope;
export type TBoardTypeFilter = "" | TBoardType;

export type TBoardListSort =
  | "default"
  | "name"
  | "updatedAt"
  | "createdAt"
  | "postCount"
  | "creatorName";

export type TBoardListFilterCounts = {
  todos: number;
  school: number;
  season: number;
  official: number;
  user: number;
  syllabus: number;
  general: number;
};


type Props = {
  keyword: string;
  onKeywordChange: (value: string) => void;
  sortBy: TBoardListSort;
  onSortByChange: (value: TBoardListSort) => void;
  hasTodosOnly: boolean;
  onHasTodosOnlyChange: (value: boolean) => void;
  scopeFilter: TBoardScopeFilter;
  onScopeFilterChange: (value: TBoardScopeFilter) => void;
  boardTypeFilter: TBoardTypeFilter;
  onBoardTypeFilterChange: (value: TBoardTypeFilter) => void;
  linkFilter: TBoardLinkFilter;
  onLinkFilterChange: (value: TBoardLinkFilter) => void;
  counts: TBoardListFilterCounts;
  onClear: () => void;
  open: boolean;
};

const CHIP_TONE_CLASS: Record<string, string> = {
  All: bStyle.filterChipToneAll,
  Approval: bStyle.filterChipToneApproval,
  Optional: bStyle.filterChipToneOptional,
  Submitted: bStyle.filterChipToneSubmitted,
  Scheduled: bStyle.filterChipToneScheduled,
  Direct: bStyle.filterChipToneDirect,
  Pending: bStyle.filterChipTonePending,
};

const ChipIcon = ({ type }: { type: string }) => (
  <span className={bStyle.filterChipIcon} aria-hidden>
    <Svg type={type} width="12px" height="12px" />
  </span>
);

const BoardListFilterBar = ({
  keyword,
  onKeywordChange,
  sortBy,
  onSortByChange,
  hasTodosOnly,
  onHasTodosOnlyChange,
  scopeFilter,
  onScopeFilterChange,
  boardTypeFilter,
  onBoardTypeFilterChange,
  linkFilter,
  onLinkFilterChange,
  counts,
  onClear,
  open,
}: Props) => {
  const { t } = useTranslation("boards");
  const hasAnyFilter =
    !!keyword.trim() ||
    hasTodosOnly ||
    !!scopeFilter ||
    !!boardTypeFilter ||
    !!linkFilter;

  const isAllActive =
    !hasTodosOnly && !scopeFilter && !boardTypeFilter && !linkFilter;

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
            placeholder={t("filter.searchPlaceholder")}
            value={keyword}
            onChange={(e) => onKeywordChange(e.target.value)}
          />
        </div>
        <label className={bStyle.sortSelectWrap}>
          <span className={bStyle.sortSelectLabel}>{t("filter.sortLabel")}</span>
          <select
            className={bStyle.sortSelect}
            value={sortBy}
            onChange={(e) => onSortByChange(e.target.value as TBoardListSort)}
            aria-label={t("filter.sortAria")}
          >
            {BOARD_LIST_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(`filter.sort.${value}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className={bStyle.filterChipRow}
        role="group"
        aria-label={t("filter.filterAria")}
      >
        <button
          type="button"
          className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.All} ${
            isAllActive ? bStyle.filterChipActive : ""
          }`}
          aria-pressed={isAllActive}
          onClick={() => {
            onHasTodosOnlyChange(false);
            onScopeFilterChange("");
            onBoardTypeFilterChange("");
            onLinkFilterChange("");
          }}
        >
          <ChipIcon type="list" />
          {t("filter.all")}
        </button>

        {counts.todos > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Approval} ${
              hasTodosOnly ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={hasTodosOnly}
            onClick={() => onHasTodosOnlyChange(!hasTodosOnly)}
          >
            <ChipIcon type="list_check" />
            {t("filter.todos", { count: counts.todos })}
          </button>
        )}

        {counts.syllabus > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Pending} ${
              linkFilter === "syllabus" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={linkFilter === "syllabus"}
            onClick={() =>
              onLinkFilterChange(linkFilter === "syllabus" ? "" : "syllabus")
            }
          >
            <ChipIcon type="file" />
            {t("filter.course", { count: counts.syllabus })}
          </button>
        )}

        {counts.general > 0 && counts.syllabus > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              linkFilter === "general" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={linkFilter === "general"}
            onClick={() =>
              onLinkFilterChange(linkFilter === "general" ? "" : "general")
            }
          >
            <ChipIcon type="list" />
            {t("filter.general", { count: counts.general })}
          </button>
        )}

        {counts.school > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Optional} ${
              scopeFilter === "school" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={scopeFilter === "school"}
            onClick={() =>
              onScopeFilterChange(scopeFilter === "school" ? "" : "school")
            }
          >
            <ChipIcon type="school" />
            {t("filter.school", { count: counts.school })}
          </button>
        )}

        {counts.season > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Scheduled} ${
              scopeFilter === "season" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={scopeFilter === "season"}
            onClick={() =>
              onScopeFilterChange(scopeFilter === "season" ? "" : "season")
            }
          >
            <ChipIcon type="calender" />
            {t("filter.season", { count: counts.season })}
          </button>
        )}

        {counts.official > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Submitted} ${
              boardTypeFilter === "official" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={boardTypeFilter === "official"}
            onClick={() =>
              onBoardTypeFilterChange(
                boardTypeFilter === "official" ? "" : "official"
              )
            }
          >
            <ChipIcon type="check" />
            {t("filter.official", { count: counts.official })}
          </button>
        )}

        {counts.user > 0 && (
          <button
            type="button"
            className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.Direct} ${
              boardTypeFilter === "user" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={boardTypeFilter === "user"}
            onClick={() =>
              onBoardTypeFilterChange(boardTypeFilter === "user" ? "" : "user")
            }
          >
            <ChipIcon type="user" />
            {t("filter.user", { count: counts.user })}
          </button>
        )}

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

export default BoardListFilterBar;
