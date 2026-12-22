/**
 * 문서 탭 — 새 디자인에서 왼쪽에 늘 남아 있는 문서 목록 칸
 * (오른쪽에서 문서를 읽거나 쓰는 동안에도 다른 문서로 바로 옮겨 갈 수 있게)
 */

import Svg from "assets/svg/Svg";
import { TPost } from "types/post";
import { TDocsViewCounts, TDocsViewFilter } from "./DocsListFilterBar";
import { formatPermissionRead, formatShortDate } from "./docsFormat";
import bStyle from "../boards.module.scss";
import style from "./docsSplit.module.scss";

/** 알약 색은 휴대폰 문서 목록(DocsListFilterBar)·활동 목록과 같은 색을 쓴다 */
const FILTER_CHIPS: {
  value: Exclude<TDocsViewFilter, "">;
  label: string;
  toneClass: string;
}[] = [
  {
    value: "unread",
    label: "안 읽음",
    toneClass: bStyle.filterChipToneApproval,
  },
  { value: "pinned", label: "공지", toneClass: bStyle.filterChipToneOptional },
  { value: "draft", label: "비공개", toneClass: bStyle.filterChipToneDraft },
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
  onSelect,
  collapsed,
  onToggleCollapsed,
}: Props) => {
  if (collapsed) {
    return (
      <aside className={style.rail} aria-label="문서 목록 (접힘)">
        <button
          type="button"
          className={style.iconBtn}
          title="문서 목록 펴기"
          aria-label="문서 목록 펴기"
          aria-expanded={false}
          onClick={onToggleCollapsed}
        >
          <Svg type="chevronRight" width="18px" height="18px" />
        </button>
        <span className={style.railCount} title={`문서 ${totalCount}개`}>
          {totalCount}
        </span>
        {canWrite && (
          <button
            type="button"
            className={`${style.iconBtn} ${style.iconBtnPrimary}`}
            title="새 문서"
            aria-label="새 문서"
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
    <aside className={style.sidebar} aria-label="문서 목록">
      <div className={style.sidebarHead}>
        <div className={style.sidebarTitleWrap}>
          <button
            type="button"
            className={style.collapseBtn}
            title="문서 목록 접기"
            aria-label="문서 목록 접기"
            aria-expanded
            onClick={onToggleCollapsed}
          >
            <Svg type="chevronLeft" width="18px" height="18px" />
          </button>
          <h3 className={style.sidebarTitle}>
            문서 <span className={style.sidebarCount}>{totalCount}</span>
          </h3>
        </div>
        {canWrite && (
          <div className={style.sidebarActions}>
            <button
              type="button"
              className={style.iconBtn}
              title="마크다운 파일로 문서 만들기 (.md)"
              aria-label="마크다운 파일로 문서 만들기"
              onClick={onImportMarkdown}
            >
              <Svg type="upload" width="18px" height="18px" />
            </button>
            <button type="button" className={style.primaryBtn} onClick={onNew}>
              <Svg type="plus" width="16px" height="16px" />새 문서
            </button>
          </div>
        )}
      </div>

      <label className={style.search}>
        <Svg type="search" width="16px" height="16px" />
        <input
          type="search"
          placeholder="제목, 작성자 검색"
          value={keyword}
          onChange={(e) => onKeywordChange(e.target.value)}
          aria-label="문서 검색"
        />
      </label>

      {visibleChips.length > 0 && (
        <div className={style.chips} role="radiogroup" aria-label="문서 보기">
          <button
            type="button"
            className={`${bStyle.filterChip} ${bStyle.filterChipToneAll} ${
              filter === "" ? bStyle.filterChipActive : ""
            }`}
            aria-pressed={filter === ""}
            onClick={() => onFilterChange("")}
          >
            전체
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
              {chip.label} {counts[chip.value]}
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
                제목 없음
              </span>
              <span className={style.itemMeta}>작성 중 · 비공개</span>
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
                  type={selected && editing ? "edit" : "menuBook"}
                  width="16px"
                  height="16px"
                />
              </span>
              <span className={style.itemText}>
                <span className={style.itemTitle}>
                  {post.title || "제목 없음"}
                  {post.isPinned && <span className={style.tagPin}>공지</span>}
                  {post.isDraft && (
                    <span className={style.tagDraft}>비공개</span>
                  )}
                </span>
                <span className={style.itemMeta}>
                  {selected && editing
                    ? "수정 중"
                    : [
                        post.authorName,
                        formatShortDate(post.createdAt),
                        `읽기: ${formatPermissionRead(post)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                </span>
              </span>
              {post.isUnread && (
                <span className={style.unreadDot} aria-label="안 읽음" />
              )}
            </button>
          );
        })}
        {posts.length === 0 && !composingNew && (
          <p className={style.listEmpty}>
            {totalCount === 0
              ? "아직 작성된 문서가 없습니다."
              : "조건에 맞는 문서가 없습니다."}
          </p>
        )}
      </div>
    </aside>
  );
};

export default DocsSidebar;
