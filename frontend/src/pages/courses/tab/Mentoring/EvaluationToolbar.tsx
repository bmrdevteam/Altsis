import i18n from "i18n";
import { ReactNode } from "react";
import Svg from "assets/svg/Svg";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import CollapsibleFilterBar, {
  FilterCollapseToggle,
} from "pages/boards/CollapsibleFilterBar";
import {
  FILTER_BAR_OPEN_KEYS,
  useFilterBarOpen,
} from "pages/boards/filterBarOpen";
import bStyle from "pages/boards/boards.module.scss";
import aStyle from "pages/boards/altBoard/altBoard.module.scss";

export type TEvalColumnOption = {
  key: string;
  text: string;
};

type Props = {
  title?: string;
  count?: number;
  keyword: string;
  onKeywordChange: (value: string) => void;
  columns: TEvalColumnOption[];
  visibleKeys: Set<string>;
  onToggle: (key: string) => void;
  onShowAll: () => void;
  onReset: () => void;
  /** 수업 보드가 있을 때 활동→평가 가져오기 */
  onImportFromBoard?: () => void;
  /** CSV 양식 다운로드 */
  onDownloadCsvTemplate?: () => void;
  /** CSV로 평가 가져오기 */
  onImportFromCsv?: () => void;
  children?: ReactNode;
};

const CHIP_TONES = [
  bStyle.filterChipToneOptional,
  bStyle.filterChipToneSubmitted,
  bStyle.filterChipToneScheduled,
  bStyle.filterChipToneApproval,
  bStyle.filterChipTonePending,
  bStyle.filterChipToneDirect,
];

/**
 * 평가 탭: 검색·필터 → 활동/문서와 동일한 섹션 헤더 → 본문
 */
const EvaluationToolbar = ({
  title = i18n.t("courses:tab.evaluation"),
  count,
  keyword,
  onKeywordChange,
  columns,
  visibleKeys,
  onToggle,
  onShowAll,
  onReset,
  onImportFromBoard,
  onDownloadCsvTemplate,
  onImportFromCsv,
  children,
}: Props) => {
  const allVisible =
    columns.length > 0 && columns.every((c) => visibleKeys.has(c.key));
  const hasFilter = !!keyword.trim() || (!allVisible && columns.length > 0);
  const { open: filterBarOpen, onToggle: toggleFilterBar } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.evaluation
  );

  return (
    <div className={aStyle.formList}>
      <section className={aStyle.formSectionPanel}>
        <div className={aStyle.formSectionHeaderStatic}>
          <div className={aStyle.formSectionHeaderMain}>
            <h3 className={aStyle.formSectionTitle}>{title}</h3>
            {typeof count === "number" && (
              <span className={aStyle.formSectionCount}>{count}</span>
            )}
          </div>
          <div className={aStyle.formListToolbar} style={{ gap: 8 }}>
            <FilterCollapseToggle
              open={filterBarOpen}
              onToggle={toggleFilterBar}
              className={aStyle.formCardIconBtn}
              activeClassName={aStyle.formCardIconBtnActive}
              iconSize="20px"
            />
            {onDownloadCsvTemplate && (
              <button
                type="button"
                className={`${bStyle.filterChip} ${bStyle.filterChipToneScheduled}`}
                onClick={onDownloadCsvTemplate}
              >
                {i18n.t("courses:evalBar.csvTemplate")}
              </button>
            )}
            {onImportFromCsv && (
              <button
                type="button"
                className={`${bStyle.filterChip} ${bStyle.filterChipToneOptional}`}
                onClick={onImportFromCsv}
              >
                {i18n.t("courses:evalBar.csvImport")}
              </button>
            )}
            {onImportFromBoard && (
              <button
                type="button"
                className={`${bStyle.filterChip} ${bStyle.filterChipToneDirect}`}
                onClick={onImportFromBoard}
              >
                {i18n.t("courses:evalBar.boardImport")}
              </button>
            )}
          </div>
        </div>
        <div className={aStyle.formSectionBody}>
          <CollapsibleFilterBar open={filterBarOpen}>
            <div className={mergeStyle.mergeSearchBar}>
              <div className={mergeStyle.mergeSearchInputWrap}>
                <span className={mergeStyle.mergeSearchIcon}>
                  <Svg type="search" width="18px" height="18px" />
                </span>
                <input
                  className={mergeStyle.mergeSearchInput}
                  type="search"
                  placeholder={i18n.t("courses:evalBar.searchPlaceholder")}
                  value={keyword}
                  onChange={(e) => onKeywordChange(e.target.value)}
                  aria-label={i18n.t("courses:evalBar.searchAria")}
                />
              </div>
            </div>

            {columns.length > 0 && (
              <div
                className={bStyle.filterChipRow}
                role="group"
                aria-label={i18n.t("courses:evalBar.columnsAria")}
              >
                <button
                  type="button"
                  className={`${bStyle.filterChip} ${bStyle.filterChipToneAll} ${
                    allVisible ? bStyle.filterChipActive : ""
                  }`}
                  aria-pressed={allVisible}
                  onClick={onShowAll}
                >
                  <span className={bStyle.filterChipIcon} aria-hidden>
                    <Svg type="list" width="12px" height="12px" />
                  </span>
                  {i18n.t("courses:c.all")}
                </button>

                {columns.map((col, i) => {
                  const active = visibleKeys.has(col.key);
                  return (
                    <button
                      key={col.key}
                      type="button"
                      className={`${bStyle.filterChip} ${
                        CHIP_TONES[i % CHIP_TONES.length]
                      } ${active ? bStyle.filterChipActive : ""}`}
                      aria-pressed={active}
                      onClick={() => onToggle(col.key)}
                    >
                      {col.text}
                    </button>
                  );
                })}

                {hasFilter && (
                  <button
                    type="button"
                    className={bStyle.filterChipReset}
                    onClick={onReset}
                  >
                    {i18n.t("courses:c.reset")}
                  </button>
                )}
              </div>
            )}
          </CollapsibleFilterBar>
          {children}
        </div>
      </section>
    </div>
  );
};

export default EvaluationToolbar;
