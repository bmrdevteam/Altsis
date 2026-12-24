import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useMemo, useState } from "react";
import style from "./altBoard.module.scss";
import { TAltFormField } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { approvalRowFieldTitle } from "./sheetApprovalList";
import {
  matchesResponseQuery,
  responseQueryWords,
  responseSearchText,
} from "./myResponseSearch";

/** 목차의 내 응답 묶음에 처음 보여 줄 제출본 수 */
const OUTLINE_SUBMITTED_LIMIT = 3;
/** 검색할 때 처음 보여 줄 결과 수 */
const OUTLINE_SEARCH_LIMIT = 20;

export const formatMonthDay = (raw?: string) =>
  raw
    ? new Date(raw).toLocaleDateString(intlLocale(), {
        month: "long",
        day: "numeric",
      })
    : "";

export const submittedOutlineLabel = (row: Pick<TAltSheetRow, "_submittedAt">) =>
  i18n.t("forms:misc.mine.submittedAt", { date: formatMonthDay(row._submittedAt) });

export type TOutlineResponse = {
  key: string;
  label: string;
  tag?: string;
  tagKind?: "done" | "writing" | "draft";
  active: boolean;
  onClick: () => void;
};

type Props = {
  /** submittedRows와 같은 순서의 목차 항목 */
  submitted: TOutlineResponse[];
  submittedRows: TAltSheetRow[];
  writing: TOutlineResponse[];
  fields: TAltFormField[] | undefined;
};

/** 응답 목차의 "내 응답" 묶음. 제출본이 많으면 제목·내용으로 찾을 수 있다. */
export default function OutlineMyResponses({
  submitted,
  submittedRows,
  writing,
  fields,
}: Props) {
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState("");

  // 응답마다 찾을 글과 제목은 한 번만 만든다 (타자마다 다시 만들지 않음)
  const index = useMemo(
    () =>
      submittedRows.map((row) => ({
        text: responseSearchText(row.data, fields, [submittedOutlineLabel(row)]),
        title: approvalRowFieldTitle(row.data, fields),
      })),
    [submittedRows, fields]
  );

  if (submitted.length + writing.length <= 1) return null;

  const words = responseQueryWords(query);
  const searching = words.length > 0;
  const found = submitted
    .map((item, i) => ({ item, title: index[i]?.title || "" }))
    .filter(
      (_, i) => !searching || matchesResponseQuery(index[i]?.text || "", words)
    );
  const limit = searching ? OUTLINE_SEARCH_LIMIT : OUTLINE_SUBMITTED_LIMIT;
  // 지금 보는 응답은 늘 보인다
  const visible = showAll
    ? found
    : found.filter((entry, k) => k < limit || entry.item.active);
  const hiddenCount = found.length - visible.length;
  const canCollapse = showAll && found.length > limit;

  const renderItem = (item: TOutlineResponse, title = "") => (
    <button
      key={item.key}
      type="button"
      className={`${style.builderOutlineItem} ${
        item.active ? style.builderOutlineItemActive : ""
      }`}
      aria-current={item.active ? "true" : undefined}
      title={title || undefined}
      onClick={item.onClick}
    >
      <span className={style.builderOutlineLabel}>
        {searching && title ? `${item.label} · ${title}` : item.label}
      </span>
      {item.tag && (
        <span
          className={`${style.outlineTag} ${
            item.tagKind === "done"
              ? style.outlineTagDone
              : item.tagKind === "writing"
                ? style.outlineTagWriting
                : ""
          }`}
        >
          {item.tag}
        </span>
      )}
    </button>
  );

  return (
    <div className={style.rendererOutlineGroup}>
      <div className={style.builderOutlineHeading}>{i18n.t("forms:misc.mine.title")}</div>
      {submitted.length > OUTLINE_SUBMITTED_LIMIT && (
        <input
          type="search"
          className={style.outlineSearchInput}
          value={query}
          placeholder={i18n.t("forms:misc.mine.search")}
          aria-label={i18n.t("forms:misc.mine.searchAria")}
          onChange={(e) => {
            setQuery(e.target.value);
            setShowAll(false);
          }}
        />
      )}
      {visible.map(({ item, title }) => renderItem(item, title))}
      {searching && found.length === 0 && (
        <div className={style.outlineSearchEmpty}>{i18n.t("forms:misc.mine.none")}</div>
      )}
      {(hiddenCount > 0 || canCollapse) && (
        <button
          type="button"
          className={style.outlineMoreBtn}
          onClick={() => setShowAll((v) => !v)}
        >
          {hiddenCount > 0
            ? i18n.t(`forms:misc.mine.${searching ? "moreFound" : "moreSubmitted"}${hiddenCount === 1 ? "One" : "Many"}`, { n: hiddenCount })
            : i18n.t("forms:misc.mine.collapse")}
        </button>
      )}
      {writing.map((item) => renderItem(item))}
    </div>
  );
}
