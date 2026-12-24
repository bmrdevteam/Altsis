import i18n from "i18n";
import { CSSProperties } from "react";
import Svg from "assets/svg/Svg";
import { TBoard } from "types/board";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { getBoardScopeLabel } from "utils/boardLabels";
import style from "./boardGalleryView.module.scss";

/** 표지 사진이 없을 때 표지에 크게 쓰는 두 글자(앞의 연도·학년도는 건너뜀) */
const coverInitial = (name: string) =>
  name
    .replace(/^\d{4}(학년도)?\s*/, "")
    .trim()
    .slice(0, 2);

type Props = {
  boards: TBoard[];
  selectedBoard: TBoard | null;
  onSelect: (board: TBoard) => void;
  onTogglePin: (board: TBoard) => void;
  onDuplicate?: (board: TBoard) => void;
  onManage?: (board: TBoard) => void;
  canManageBoard?: (board: TBoard) => boolean;
  todoCountByBoard?: Record<string, number>;
};

const BoardGalleryView = ({
  boards,
  selectedBoard,
  onSelect,
  onTogglePin,
  onDuplicate,
  onManage,
  canManageBoard,
  todoCountByBoard,
}: Props) => {
  if (boards.length === 0) {
    return <div className={style.empty}>{i18n.t("boards:gallery.empty")}</div>;
  }

  const pinnedBoards = boards.filter((b) => b.isFavorited);
  const unpinnedBoards = boards.filter((b) => !b.isFavorited);

  const renderCard = (board: TBoard) => {
    const todoCount = todoCountByBoard?.[board._id] || 0;
    const manageable = canManageBoard?.(board);
    const pinned = !!board.isFavorited;
    const boardColor = resolveBoardCoverColor(
      board.coverColor,
      board._id || board.name
    );
    return (
      <div
        key={board._id}
        className={`${style.card} ${pinned ? style.cardPinned : ""} ${
          selectedBoard?._id === board._id ? style.selected : ""
        }`}
        onClick={() => onSelect(board)}
        // 새 디자인 스타일: 뱃지를 보드 색으로 칠할 때 씀
        style={{ "--board-color": boardColor } as CSSProperties}
      >
        <div
          className={style.cardCover}
          style={{
            backgroundImage: board.coverImage
              ? `url(${board.coverImage})`
              : undefined,
            backgroundColor: !board.coverImage ? boardColor : undefined,
          }}
        >
          {!board.coverImage && (
            <span className={style.cardInitial} aria-hidden>
              {coverInitial(board.name)}
            </span>
          )}
        </div>

        <div className={style.cardBody}>
          <button
            type="button"
            className={`${style.pinBtn} ${pinned ? style.active : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              onTogglePin(board);
            }}
            title={pinned ? i18n.t("boards:gallery.unpin") : i18n.t("boards:gallery.pin")}
            aria-label={pinned ? i18n.t("boards:gallery.unpin") : i18n.t("boards:gallery.pin")}
            aria-pressed={pinned}
          >
            <Svg type="pin" width="16px" height="16px" />
          </button>

          <div className={style.cardName}>
            <span className={style.cardTitle}>
              {board.isDefault && "📢 "}
              {board.name}
            </span>
            {todoCount > 0 && (
              <span
                className={style.todoBadge}
                title={i18n.t(todoCount === 1 ? "boards:gallery.todoOne" : "boards:gallery.todoMany", { n: todoCount })}
                aria-label={i18n.t(todoCount === 1 ? "boards:gallery.todoOne" : "boards:gallery.todoMany", { n: todoCount })}
              >
                {todoCount > 99 ? "99+" : todoCount}
              </span>
            )}
            {(board.syllabus || board.syllabusMeta) && (
              <span
                className={`${style.badge} ${style.badgeSyllabus}`}
                title={i18n.t("boards:gallery.courseBoard")}
              >
                {i18n.t("boards:gallery.course")}
              </span>
            )}
            <span className={`${style.badge} ${style.badgeUser}`}>
              {getBoardScopeLabel(board)}
            </span>
            {board.boardType === "user" && (
              <span className={`${style.badge} ${style.badgeUser}`}>
                {i18n.t("boards:gallery.user")}
              </span>
            )}
          </div>

          {board.description && (
            <div className={style.cardDescription}>{board.description}</div>
          )}

          <div className={style.cardFooter}>
            <div className={style.cardMeta}>
              <span>{i18n.t("boards:gallery.creator", { name: board.creatorName?.trim() || "-" })}</span>
            </div>
            {manageable && (onDuplicate || onManage) && (
              <div
                className={style.cardActions}
                onClick={(e) => e.stopPropagation()}
              >
                {onDuplicate && (
                  <button
                    type="button"
                    title={i18n.t("boards:gallery.duplicate")}
                    className={style.iconBtn}
                    onClick={() => onDuplicate(board)}
                  >
                    <Svg type="copy" width="16px" height="16px" />
                  </button>
                )}
                {onManage && (
                  <button
                    type="button"
                    title={i18n.t("boards:gallery.manage")}
                    className={style.iconBtn}
                    onClick={() => onManage(board)}
                  >
                    <Svg type="settings" width="16px" height="16px" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={style.sections}>
      {pinnedBoards.length > 0 && (
        <section className={style.section} aria-label={i18n.t("boards:gallery.pinnedAria")}>
          <div className={style.sectionHeader}>
            <span className={style.sectionHeaderPin} aria-hidden>
              <Svg type="pin" width="12px" height="12px" />
            </span>
            {i18n.t("boards:gallery.pinnedCount", { n: pinnedBoards.length })}
          </div>
          <div className={style.container}>{pinnedBoards.map(renderCard)}</div>
        </section>
      )}
      {unpinnedBoards.length > 0 && (
        <section className={style.section} aria-label={i18n.t("boards:gallery.listAria")}>
          {pinnedBoards.length > 0 && (
            <div className={style.sectionHeader}>
              {i18n.t("boards:gallery.allCount", { n: unpinnedBoards.length })}
            </div>
          )}
          <div className={style.container}>
            {unpinnedBoards.map(renderCard)}
          </div>
        </section>
      )}
    </div>
  );
};

export default BoardGalleryView;
