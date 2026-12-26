/**
 * 문서 탭 — 새 디자인에서 왼쪽에 늘 남아 있는 문서 목록 칸
 * (오른쪽에서 문서를 읽거나 쓰는 동안에도 다른 문서로 바로 옮겨 갈 수 있게)
 */

import { useTranslation } from "react-i18next";
import Svg from "assets/svg/Svg";
import { docIcon } from "components/editorModes/sources";
import { TPost } from "types/post";
import { TDocsViewCounts, TDocsViewFilter } from "./DocsListFilterBar";
import { formatPermissionRead, formatShortDate } from "./docsFormat";
import bStyle from "../boards.module.scss";
import style from "./docsSplit.module.scss";

/** 알약 색은 휴대폰 문서 목록(DocsListFilterBar)·활동 목록과 같은 색을 쓴다 */
const FILTER_CHIPS: {
  value: Exclude<TDocsViewFilter, "">;
  toneClass: string;
}[] = [
  { value: "unread", toneClass: bStyle.filterChipToneApproval },
  { value: "pinned", toneClass: bStyle.filterChipToneOptional },
  { value: "draft", toneClass: bStyle.filterChipToneDraft },
];

type Props = {
  posts: TPost[];
  totalCount: number;
  keyword: string;
  onKeywordChange: (value: string) => void;
  filter: TDocsViewFilter;
  onFilterChange: (value: TDocsViewFilter) => void;
  counts: TDocsViewCounts;
  selectedId?: string;
  /** 오른쪽에서 고른 문서를 고치는 중이면 목록을 흐리게 */
  editing: boolean;
  /** 아직 저장하지 않은 새 문서를 쓰는 중 */
  composingNew: boolean;
  canWrite: boolean;
  onNew: () => void;
  onImportMarkdown: () => void;
  /** 「템플릿」(#2822): 문서 템플릿을 골라 초안 만들기 */
  onTemplate: () => void;
  /** 「샘플」: 내용과 스타일을 골라 새 문서 시작하기 */
  onSample: () => void;
  onSelect: (post: TPost) => void;
  /** 목록 칸을 접어 본문을 넓게 볼 때 */
  collapsed: boolean;
  onToggleCollapsed: () => void;
};

const DocsSidebar = ({
  posts,
  totalCount,
  keyword,
  onKeywordChange,
  filter,
  onFilterChange,
  counts,
  selectedId,
  editing,
  composingNew,
  canWrite,
  onNew,
  onImportMarkdown,
  onTemplate,
  onSample,
  onSelect,
  collapsed,
  onToggleCollapsed,
}: Props) => {
  const { t } = useTranslation("boards");
  if (collapsed) {
    return (
      <aside className={style.rail} data-fill-hide="" aria-label={t("docs.listCollapsedAria")}>
        <button
          type="button"
          className={style.iconBtn}
          title={t("docs.expand")}
          aria-label={t("docs.expand")}
          aria-expanded={false}
          onClick={onToggleCollapsed}
        >
          <Svg type="chevronRight" width="18px" height="18px" />
        </button>
        <span className={style.railCount} title={t(totalCount === 1 ? "docs.countTitleOne" : "docs.countTitleMany", { count: totalCount })}>
          {totalCount}
        </span>
        {canWrite && (
          <button
            type="button"
            className={`${style.iconBtn} ${style.iconBtnPrimary}`}
            title={t("docs.new")}
            aria-label={t("docs.new")}
            onClick={onNew}
          >
            <Svg type="plus" width="18px" height="18px" />
          </button>
        )}
      </aside>
    );
  }

  const visibleChips = FILTER_CHIPS.filter(
    (chip) => counts[chip.value] > 0 || filter === chip.value,
  );

  return (
    <aside className={style.sidebar} data-fill-hide="" aria-label={t("docs.listAria")}>
      <div className={style.sidebarHead}>
        <div className={style.sidebarTitleWrap}>
          <button
            type="button"
            className={style.collapseBtn}
            title={t("docs.collapse")}
            aria-label={t("docs.collapse")}
            aria-expanded
            onClick={onToggleCollapsed}
          >
            <Svg type="chevronLeft" width="18px" height="18px" />
          </button>
          <h3 className={style.sidebarTitle}>
            {t("docs.title")} <span className={style.sidebarCount}>{totalCount}</span>
          </h3>
        </div>
        {canWrite && (
          <div className={style.sidebarActions}>
            <button
              type="button"
              className={style.iconBtn}
              title={t("docs.importMd")}
              aria-label={t("docs.importMdAria")}
              onClick={onImportMarkdown}
            >
              <Svg type="upload" width="18px" height="18px" />
            </button>
            <button
              type="button"
              className={style.iconBtn}
              title={t("sample.open")}
              aria-label={t("sample.open")}
              onClick={onSample}
            >
              <Svg type="dashboard" width="18px" height="18px" />
            </button>
            <button
              type="button"
              className={style.iconBtn}
              title={t("activity.createFromTemplate")}
              aria-label={t("activity.createFromTemplate")}
              onClick={onTemplate}
            >
              <Svg type="article" width="18px" height="18px" />
            </button>
            <button type="button" className={style.primaryBtn} onClick={onNew}>
              <Svg type="plus" width="16px" height="16px" />
              {t("docs.new")}
            </button>
          </div>
        )}
      </div>

      <label className={style.search}>
        <Svg type="search" width="16px" height="16px" />
        <input
          type="search"
          placeholder={t("docs.searchShort")}
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          aria-label={t("docs.searchAria")}
        />
      </label>

      {visibleChips.length > 0 && (
        <div className={style.chips} role="radiogroup" aria-label={t("docs.viewAria")}>
          <button
            type="button"
            className={`${bStyle.filterChip} ${bStyle.filterChipToneAll} ${
              filter === "" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={filter === ""}
            onClick={() => onFilterChange("")}
          >
            {t("docs.all")}
          </button>
          {visibleChips.map((chip) => (
            <button
              key={chip.value}
              type="button"
              className={`${bStyle.filterChip} ${chip.toneClass} ${
                filter === chip.value ? bStyle.filterChipActive : ""
              }`}
              aria-pressed={filter === chip.value}
              onClick={() =>
                onFilterChange(filter === chip.value ? "" : chip.value)
              }
            >
              {t(`docs.chip.${chip.value}`)} {counts[chip.value]}
            </button>
          ))}
        </div>
      )}

      <div className={`${style.list} ${editing ? style.listDimmed : ""}`}>
        {composingNew && (
          <div className={`${style.item} ${style.itemOn}`}>
            <span className={style.itemIcon} aria-hidden>
              <Svg type="edit" width="16px" height="16px" />
            </span>
            <span className={style.itemText}>
              <span className={`${style.itemTitle} ${style.itemTitleEmpty}`}>
                {t("docs.untitled")}
              </span>
              <span className={style.itemMeta}>{t("docs.composingMeta")}</span>
            </span>
          </div>
        )}
        {posts.map((post) => {
          const selected = post._id === selectedId && !composingNew;
          return (
            <button
              key={post._id}
              type="button"
              className={`${style.item} ${selected ? style.itemOn : ""}`}
              aria-current={selected ? "true" : undefined}
              onClick={() => onSelect(post)}
            >
              <span
                className={`${style.itemIcon} ${
                  post.isPinned ? style.itemIconPinned : ""
                }`}
                aria-hidden
              >
                <Svg
                  type={(selected && editing ? "edit" : docIcon(post.docSource?.mode)) as any}
                  width="16px"
                  height="16px"
                />
              </span>
              <span className={style.itemText}>
                <span className={style.itemTitle}>
                  {post.title || t("docs.untitled")}
                  {post.isPinned && (
                    <span className={style.tagPin}>{t("docs.chip.pinned")}</span>
                  )}
                  {post.isDraft && (
                    <span className={style.tagDraft}>{t("docs.chip.draft")}</span>
                  )}
                </span>
                <span className={style.itemMeta}>
                  {selected && editing
                    ? t("docs.editing")
                    : [
                        post.authorName,
                        formatShortDate(post.createdAt),
                        t("docs.readBy", { who: formatPermissionRead(post) }),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </span>
              {post.isUnread && (
                <span className={style.unreadDot} aria-label={t("docs.chip.unread")} />
              )}
            </button>
          );
        })}
        {posts.length === 0 && !composingNew && (
          <p className={style.listEmpty}>
            {totalCount === 0
              ? t("docs.empty")
              : t("docs.emptyFiltered")}
          </p>
        )}
      </div>
    </aside>
  );
};

export default DocsSidebar;
