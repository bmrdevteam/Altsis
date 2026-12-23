import i18n from "i18n";
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import MergeStyleFilterBar, {
  type MergeFilterField,
} from "components/mergeFilter/MergeStyleFilterBar";
import CollapsibleFilterBar from "../CollapsibleFilterBar";
import bStyle from "../boards.module.scss";
import style from "./altBoard.module.scss";
import {
  hasSheetFieldFilters,
  RESPONDENT_FILTER_KEY,
} from "./sheetRowFilter";

export type TSheetColumnChip = {
  fieldId: string;
  label: string;
};

const COLUMN_TONE_CLASSES = [
  bStyle.filterChipToneOptional,
  bStyle.filterChipToneScheduled,
  bStyle.filterChipToneDraft,
  bStyle.filterChipToneSubmitted,
  bStyle.filterChipToneApproval,
  bStyle.filterChipToneClosed,
  bStyle.filterChipTonePending,
  bStyle.filterChipToneDirect,
] as const;

const toneClassForColumn = (fieldId: string, index: number): string => {
  if (fieldId === "_formTitle") return bStyle.filterChipToneApproval;
  if (fieldId === "_respondent") return bStyle.filterChipToneSubmitted;
  if (fieldId === "_submittedAt") return bStyle.filterChipToneClosed;
  return COLUMN_TONE_CLASSES[index % COLUMN_TONE_CLASSES.length];
};

type Props = {
  keyword: string;
  onKeywordChange: (value: string) => void;
  keywordPlaceholder?: string;
  filterFields: MergeFilterField[];
  textFilters: Record<string, string>;
  onTextFilterChange: (key: string, value: string) => void;
  dateFilters: Record<string, DateRange>;
  onDateFilterChange: (key: string, range: DateRange) => void;
  onClearKeywordAndFieldFilters: () => void;
  columns: TSheetColumnChip[];
  /** 숨긴 필드 id 집합 — 칩이 꺼진 상태 */
  hiddenColumns: Set<string>;
  onToggleColumn: (fieldId: string) => void;
  onShowAllColumns: () => void;
  onClearSearchAndSort: () => void;
  hasSearchOrSort: boolean;
  sortSlot?: ReactNode;
  open: boolean;
};

const ChipIcon = ({ type }: { type: string }) => (
  <span className={bStyle.filterChipIcon} aria-hidden>
    <Svg type={type} width="12px" height="12px" />
  </span>
);

/**
 * 검색 + 항목별 세부 필터 + 항목 표시 칩 + 정렬
 * 칩은 행 필터가 아니라 컬럼(항목) 표시 여부를 토글한다.
 */
const SheetDetailFilterBar = ({
  keyword,
  onKeywordChange,
  keywordPlaceholder = i18n.t("forms:misc.detailFilter.keyword"),
  filterFields,
  textFilters,
  onTextFilterChange,
  dateFilters,
  onDateFilterChange,
  onClearKeywordAndFieldFilters,
  columns,
  hiddenColumns,
  onToggleColumn,
  onShowAllColumns,
  onClearSearchAndSort,
  hasSearchOrSort,
  sortSlot,
  open,
}: Props) => {
  const hasHidden = hiddenColumns.size > 0;
  const allVisible = !hasHidden;
  const hasFieldFilters = hasSheetFieldFilters(textFilters, dateFilters);

  return (
    <CollapsibleFilterBar open={open} stacked>
      <MergeStyleFilterBar
        keyword={keyword}
        onKeywordChange={onKeywordChange}
        keywordPlaceholder={keywordPlaceholder}
        textFilters={textFilters}
        onTextFilterChange={onTextFilterChange}
        dateFilters={dateFilters}
        onDateFilterChange={onDateFilterChange}
        fields={filterFields}
        respondentFilterKey={RESPONDENT_FILTER_KEY}
        showRespondentFilter
        onClear={onClearKeywordAndFieldFilters}
      />

      {/* 표시 항목·정렬이 없는 보기(결재 보기, #2663)는 줄을 그리지 않는다 */}
      {(columns.length > 0 || sortSlot) && <div className={style.sheetFilterChipRow}>
        <div
          className={bStyle.filterChipRow}
          role="group"
          aria-label={i18n.t("forms:misc.detailFilter.colsAria")}
        >
          <button
            type="button"
            className={`${bStyle.filterChip} ${bStyle.filterChipToneAll} ${
              allVisible ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={allVisible}
            title={i18n.t("forms:misc.detailFilter.showAll")}
            onClick={onShowAllColumns}
          >
            <ChipIcon type="list" />
            {i18n.t("forms:misc.detailFilter.all")}
          </button>
          {columns.map((col, index) => {
            const visible = !hiddenColumns.has(col.fieldId);
            return (
              <button
                key={col.fieldId}
                type="button"
                className={`${bStyle.filterChip} ${toneClassForColumn(
                  col.fieldId,
                  index
                )} ${
                  visible ? bStyle.filterChipActive : style.sheetColumnChipOff
                }`}
                aria-pressed={visible}
                title={i18n.t(visible ? "forms:misc.detailFilter.hideCol" : "forms:misc.detailFilter.showCol", { name: col.label })}
                onClick={() => onToggleColumn(col.fieldId)}
              >
                <ChipIcon type="list" />
                {col.label}
              </button>
            );
          })}
          {(hasSearchOrSort || hasHidden || hasFieldFilters) && (
            <button
              type="button"
              className={bStyle.filterChipReset}
              onClick={() => {
                onShowAllColumns();
                onClearSearchAndSort();
              }}
            >
              {i18n.t("forms:misc.detailFilter.reset")}
            </button>
          )}
        </div>
        {sortSlot}
      </div>}
    </CollapsibleFilterBar>
  );
};

export default SheetDetailFilterBar;
