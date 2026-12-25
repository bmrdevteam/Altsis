/**
 * 자료 목록의 검색·종류 필터(#2386). 문서 탭의 필터(DocsListFilterBar)와 같은 부품을 쓴다.
 * 머리줄의 필터 단추로 펼치고 접는다.
 */
import i18n from "i18n";
import Svg from "assets/svg/Svg";
import mergeStyle from "components/mergeFilter/mergeFilter.module.scss";
import CollapsibleFilterBar from "pages/boards/CollapsibleFilterBar";
import bStyle from "pages/boards/boards.module.scss";
import { KIND_TONES } from "./materialTones";
import { kindLabel, TKindFilter } from "./materialView";

type Props = {
  open: boolean;
  keyword: string;
  onKeywordChange: (value: string) => void;
  /** 고를 수 있는 종류. 비었으면 종류 줄을 그리지 않는다. */
  kinds: TKindFilter[];
  kind: TKindFilter;
  onKindChange: (value: TKindFilter) => void;
};

const MaterialFilterBar = ({
  open,
  keyword,
  onKeywordChange,
  kinds,
  kind,
  onKindChange,
}: Props) => (
  <CollapsibleFilterBar open={open}>
    <div className={mergeStyle.mergeSearchBar}>
      <div className={mergeStyle.mergeSearchInputWrap}>
        <span className={mergeStyle.mergeSearchIcon}>
          <Svg type="search" width="18px" height="18px" />
        </span>
        <input
          className={mergeStyle.mergeSearchInput}
          type="search"
          placeholder={i18n.t("common:ui.material.search")}
          aria-label={i18n.t("common:ui.material.searchAria")}
          maxLength={100}
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
        />
      </div>
    </div>
    {kinds.length > 0 && (
      <div
        className={bStyle.filterChipRow}
        role="radiogroup"
        aria-label={i18n.t("common:ui.material.kindAria")}
      >
        {kinds.map((option) => (
          <button
            key={option}
            type="button"
            className={`${bStyle.filterChip} ${KIND_TONES[option]} ${
              kind === option ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={kind === option}
            onClick={() => onKindChange(option)}
          >
            {kindLabel(option)}
          </button>
        ))}
      </div>
    )}
  </CollapsibleFilterBar>
);

export default MaterialFilterBar;
