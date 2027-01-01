/**
 * @file Boards List Page - board list, drive (when the academy turned it on) and activity todos tabs
 */

import { useTranslation } from "react-i18next";
import {
  BOARD_LIST_TAB,
  BOARD_LIST_TAB_LEGACY_NAME,
  LEGACY_TODO_HASH,
  boardListTabKeys,
  TBoardListTab,
} from "./boardListTabs";
import { BOARD_TAB, boardTabPath, courseBoardTabName } from "utils/boardTabs";
import { CSSProperties, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import style from "style/pages/enrollment.module.scss";
import bStyle from "./boards.module.scss";
import aStyle from "./altBoard/altBoard.module.scss";

import Svg from "assets/svg/Svg";
import Tab from "components/tab/Tab";
import useDriveEnabled from "components/drive/useDriveEnabled";
import BoardsMaterials from "./BoardsMaterials";

import { TBoard, TBoardLinkFilter, TBoardListViewMode } from "types/board";
import { isSchoolManager } from "utils/schoolManager";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { getBoardScopeLabel, isSchoolOnlyBoard, isSeasonLinkedBoard } from "utils/boardLabels";

import TemplateLink from "components/template/page/TemplateLink";
import BoardStartMenu from "./popup/BoardStartMenu";
import BoardManagePopup from "./popup/BoardManage";
import BoardDuplicateFlow from "./popup/BoardDuplicateFlow";
import BoardGalleryView from "./views/BoardGalleryView";
import { FilterCollapseToggle } from "./CollapsibleFilterBar";
import { FILTER_BAR_OPEN_KEYS, useFilterBarOpen } from "./filterBarOpen";
import BoardListFilterBar, {
  TBoardListSort,
  TBoardScopeFilter,
  TBoardTypeFilter,
} from "./BoardListFilterBar";
import {
  readStoredBoardListSort,
  sortBoardsForList,
  storeBoardListSort,
} from "./boardListSort";
import BoardsActivityTodos, {
  TSchoolTodoItem,
} from "./BoardsActivityTodos";
import {
  getSchoolTodosCached,
  schoolTodosCacheKey,
  useTodosVersion,
} from "./schoolTodosCache";
import OutsideApproval from "./OutsideApproval";
import { outsideApprovalPath } from "./outsideApprovalPath";

const Boards = () => {
  const { t } = useTranslation("boards");
  const navigate = useAppNavigate();
  const location = useLocation();
  const { currentUser, currentSchool, currentRegistration, currentSeason } =
    useAuth();
  const driveEnabled = useDriveEnabled();
  const { BoardAPI, BoardFavoriteAPI, AltSheetRowAPI } = useAPIv2();
  const isModernStyle = useTheme().designStyle === "modern";

  const [boards, setBoards] = useState<TBoard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [boardEnabled, setBoardEnabled] = useState<boolean | null>(null);

  const [todos, setTodos] = useState<TSchoolTodoItem[]>([]);
  const [todosLoading, setTodosLoading] = useState(true);
  const todosVersion = useTodosVersion();

  const [boardKeyword, setBoardKeyword] = useState("");
  const [boardListSort, setBoardListSort] = useState<TBoardListSort>(
    readStoredBoardListSort
  );
  const [hasTodosOnly, setHasTodosOnly] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<TBoardScopeFilter>("");
  const [boardTypeFilter, setBoardTypeFilter] =
    useState<TBoardTypeFilter>("");
  const [linkFilter, setLinkFilter] = useState<TBoardLinkFilter>("");
  const { open: filterBarOpen, onToggle: toggleFilterBar } = useFilterBarOpen(
    FILTER_BAR_OPEN_KEYS.boards
  );
  const [boardListViewMode, setBoardListViewMode] =
    useState<TBoardListViewMode>(
      () =>
        (localStorage.getItem("boardListViewMode") as TBoardListViewMode) ||
        "table"
    );
  const [showBoardManagePopup, setShowBoardManagePopup] = useState(false);
  const [managingBoard, setManagingBoard] = useState<TBoard | null>(null);
  const [duplicatingBoard, setDuplicatingBoard] = useState<TBoard | null>(null);

  const isManager = isSchoolManager(currentUser, currentSchool?._id);

  const currentSeasonId =
    currentRegistration?.season || currentSeason?._id || undefined;

  const canCreateBoard = useMemo(() => {
    if (isManager) return true;
    const permission = currentSchool?.boardCreationPermission;
    if (currentRegistration?.role === "teacher" && permission?.teacher)
      return true;
    if (currentRegistration?.role === "student" && permission?.student)
      return true;
    return false;
  }, [currentUser, currentSchool, currentRegistration, isManager]);

  const canManageBoard = (board: TBoard) => {
    if (isManager) return true;
    if (
      board.creator &&
      String(board.creator) === String(currentUser?._id)
    ) {
      return true;
    }
    const uid = currentUser?._id ? String(currentUser._id) : "";
    if (uid && board.altBoardRole?.[uid] === "admin") return true;
    return false;
  };

  // 학교·시즌 변경 시 목록 다시 로드
  useEffect(() => {
    if (currentSchool) setIsLoading(true);
  }, [currentSchool?._id, currentSeasonId]);

  // 게시판 목록 로드
  useEffect(() => {
    if (isLoading && currentSchool) {
      BoardAPI.RBoards({
        query: {
          school: currentSchool._id,
          ...(currentSeasonId ? { season: currentSeasonId } : {}),
        },
      })
        .then(({ boards }) => {
          setBoards(boards);
          setBoardEnabled(true);
          setIsLoading(false);
        })
        .catch((err: any) => {
          if (err?.response?.data?.message === "BOARD_NOT_ENABLED") {
            setBoardEnabled(false);
          } else {
            ALERT_ERROR(err);
          }
          setIsLoading(false);
        });
    }
  }, [isLoading, currentSchool, currentSeasonId]);

  // 전역 할 일 로드 (사이드바와 캐시 공유)
  useEffect(() => {
    if (!currentSchool) return;
    setTodosLoading(true);
    const key = schoolTodosCacheKey(currentSchool._id, currentSeasonId);
    getSchoolTodosCached(key, () =>
      AltSheetRowAPI.RAltSheetRowSchoolTodos({
        query: {
          school: currentSchool._id,
          ...(currentSeasonId ? { season: currentSeasonId } : {}),
        },
      })
    )
      .then(({ items }) => {
        setTodos(items as TSchoolTodoItem[]);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        setTodos([]);
      })
      .finally(() => {
        setTodosLoading(false);
      });
  }, [currentSchool?._id, currentSeasonId, todosVersion]);

  const handleBoardClick = (board: TBoard) => {
    const coursePath = board.syllabusMeta?.coursePath;
    if (coursePath) {
      navigate(`${coursePath}#${courseBoardTabName(BOARD_TAB.activities)}`);
      return;
    }
    navigate(`/boards/${board._id}`);
  };

  const handleListViewModeChange = (mode: TBoardListViewMode) => {
    setBoardListViewMode(mode);
    localStorage.setItem("boardListViewMode", mode);
  };

  const handleBoardListSortChange = (value: TBoardListSort) => {
    setBoardListSort(value);
    storeBoardListSort(value);
  };

  const handleTogglePin = async (board: TBoard) => {
    if (!currentSchool) return;

    try {
      if (board.isFavorited) {
        await BoardFavoriteAPI.DBoardFavoriteByBoard({
          params: { boardId: board._id },
        });
      } else {
        await BoardFavoriteAPI.CBoardFavorite({
          data: { board: board._id, school: currentSchool._id },
        });
      }

      setBoards((prev) =>
        prev.map((b) =>
          b._id === board._id ? { ...b, isFavorited: !b.isFavorited } : b
        )
      );
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleManageBoard = (board: TBoard) => {
    setManagingBoard(board);
    setShowBoardManagePopup(true);
  };

  const handleDuplicateBoard = (board: TBoard) => {
    setDuplicatingBoard(board);
  };

  const handleOpenTodo = (item: TSchoolTodoItem) => {
    if (item.kind === "approve" || item.kind === "outgoing") {
      const rowId = item.rowId ? encodeURIComponent(String(item.rowId)) : "";
      if (item.outside) {
        navigate(outsideApprovalPath(String(item.boardId), String(item.rowId)));
        return;
      }
      const search = rowId ? `?approval=${rowId}` : "";
      navigate(boardTabPath(String(item.boardId), BOARD_TAB.activities, search));
      return;
    }
    if (item.kind === "grade") {
      navigate(`/boards/${item.boardId}?sheet=${item.formId}#${BOARD_TAB.activities}`);
      return;
    }
    // unsubmitted → 해당 양식 응답 화면
    navigate(`/boards/${item.boardId}?form=${item.formId}&mode=respond#${BOARD_TAB.activities}`);
  };

  const handleGoToBoardsTab = () => {
    navigate(`${location.pathname}${location.search}#${BOARD_LIST_TAB.boards}`, { replace: true });
  };

  // 구 해시 #활동 → #할 일 (목록 페이지 전용)
  useEffect(() => {
    const hash = decodeURI(location.hash || "").replace("#", "");
    if (hash === LEGACY_TODO_HASH) {
      navigate(`${location.pathname}${location.search}#${BOARD_LIST_TAB.todos}`, {
        replace: true,
      });
    }
  }, [location.hash, location.pathname, location.search, navigate]);

  const todoCountByBoard = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of todos) {
      if (!item.boardId) continue;
      counts[item.boardId] = (counts[item.boardId] || 0) + 1;
    }
    return counts;
  }, [todos]);

  /** 칩 카운트용: 키워드만 반영 (칩 필터 전) */
  const boardsForChipCounts = useMemo(() => {
    const kw = boardKeyword.trim().toLowerCase();
    if (!kw) return boards;
    return boards.filter(
      (b) =>
        (b.name || "").toLowerCase().includes(kw) ||
        (b.description || "").toLowerCase().includes(kw) ||
        (b.creatorName || "").toLowerCase().includes(kw)
    );
  }, [boards, boardKeyword]);

  const boardFilterCounts = useMemo(() => {
    let todos = 0;
    let school = 0;
    let season = 0;
    let official = 0;
    let user = 0;
    let syllabus = 0;
    let general = 0;
    for (const b of boardsForChipCounts) {
      if ((todoCountByBoard[b._id] || 0) > 0) todos += 1;
      if (isSchoolOnlyBoard(b)) school += 1;
      if (isSeasonLinkedBoard(b)) season += 1;
      if (b.boardType === "official") official += 1;
      if (b.boardType === "user") user += 1;
      if (b.syllabus || b.syllabusMeta) syllabus += 1;
      else general += 1;
    }
    return { todos, school, season, official, user, syllabus, general };
  }, [boardsForChipCounts, todoCountByBoard]);

  const hasBoardListFilters =
    !!boardKeyword.trim() ||
    hasTodosOnly ||
    !!scopeFilter ||
    !!boardTypeFilter ||
    !!linkFilter;

  const displayBoards = useMemo(() => {
    let result = boardsForChipCounts;
    if (hasTodosOnly) {
      result = result.filter((b) => (todoCountByBoard[b._id] || 0) > 0);
    }
    if (scopeFilter === "season") {
      result = result.filter((b) => isSeasonLinkedBoard(b));
    } else if (scopeFilter === "school") {
      result = result.filter((b) => isSchoolOnlyBoard(b));
    }
    if (boardTypeFilter) {
      result = result.filter((b) => b.boardType === boardTypeFilter);
    }
    if (linkFilter === "syllabus") {
      result = result.filter((b) => !!(b.syllabus || b.syllabusMeta));
    } else if (linkFilter === "general") {
      result = result.filter((b) => !(b.syllabus || b.syllabusMeta));
    }
    return sortBoardsForList(result, boardListSort);
  }, [
    boardsForChipCounts,
    hasTodosOnly,
    scopeFilter,
    boardTypeFilter,
    linkFilter,
    todoCountByBoard,
    boardListSort,
  ]);

  const pinnedBoards = useMemo(
    () => displayBoards.filter((b) => b.isFavorited),
    [displayBoards]
  );
  const unpinnedBoards = useMemo(
    () => displayBoards.filter((b) => !b.isFavorited),
    [displayBoards]
  );

  const clearBoardListFilters = () => {
    setBoardKeyword("");
    setHasTodosOnly(false);
    setScopeFilter("");
    setBoardTypeFilter("");
    setLinkFilter("");
  };

  const emptyBoardMessage = hasBoardListFilters
    ? t("list.emptyFiltered")
    : t("list.empty");

  const tabBadges: Record<string, number> = {};
  if (todos.length > 0) tabBadges[BOARD_LIST_TAB.todos] = todos.length;
  // 키는 주소·비교용, 이름은 사전에서. legacy는 예전 주소의 해시 이름.
  const listTab = (key: TBoardListTab, element: React.ReactNode) => ({
    key,
    label: t(`listTab.${key}`),
    element,
    legacy: [BOARD_LIST_TAB_LEGACY_NAME[key]],
  });

  if (boardEnabled === false) {
    return (
      <div className={`${style.section} ${bStyle.page}`}>
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "200px",
            color: "var(--accent-3)",
          }}
        >
          {t("list.disabled")}
        </div>
      </div>
    );
  }

  const renderBoardListCard = (board: TBoard, pinned: boolean) => {
    const todoCount = todoCountByBoard[board._id] || 0;
    const boardColor = resolveBoardCoverColor(
      board.coverColor,
      board._id || board.name
    );
    return (
      <div
        key={board._id}
        className={`${aStyle.formCard} ${bStyle.boardFormCard} ${
          pinned ? bStyle.boardFormCardPinned : ""
        }`}
        // 새 디자인 스타일: 카드 뱃지를 보드 색으로 칠할 때 씀
        style={{ "--board-color": boardColor } as CSSProperties}
        onClick={() => handleBoardClick(board)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            handleBoardClick(board);
          }
        }}
      >
        <div className={bStyle.boardFormCardMain}>
          <div
            className={bStyle.boardItemColorBar}
            style={{ backgroundColor: boardColor }}
          />
          <div className={aStyle.formCardLeft}>
            <div
              className={`${aStyle.formCardTitle} ${bStyle.boardTitleRow}`}
            >
              {board.isDefault && "📢 "}
              {board.name}
              {todoCount > 0 && (
                <span
                  className={bStyle.todoBadge}
                  title={t("list.todoCount", { count: todoCount })}
                  aria-label={t("list.todoCount", { count: todoCount })}
                >
                  {todoCount > 99 ? "99+" : todoCount}
                </span>
              )}
            </div>
            <div className={aStyle.formCardMeta}>
              {(board.syllabus || board.syllabusMeta) && (
                <span
                  className={`${aStyle.formCardBadge} ${aStyle.badgePending} ${bStyle.boardCardBadge}`}
                  title={t("list.courseLinked")}
                >
                  {t("list.badgeCourse")}
                </span>
              )}
              <span
                className={`${aStyle.formCardBadge} ${aStyle.badgeOptional} ${bStyle.boardCardBadge}`}
              >
                {getBoardScopeLabel(board)}
              </span>
              {board.boardType === "user" && (
                <span
                  className={`${aStyle.formCardBadge} ${aStyle.badgeOptional} ${bStyle.boardCardBadge}`}
                >
                  {t("list.badgeUser")}
                </span>
              )}
              {board.description && (
                <span className={bStyle.boardMetaDesc}>
                  {board.description}
                </span>
              )}
              <span>{t("list.creator", { name: board.creatorName?.trim() || "-" })}</span>
            </div>
          </div>
        </div>
        <div className={aStyle.formCardRight}>
          <button
            type="button"
            className={`${aStyle.formCardIconBtn} ${
              board.isFavorited ? bStyle.pinIconActive : ""
            }`}
            onClick={(e) => {
              e.stopPropagation();
              handleTogglePin(board);
            }}
            title={board.isFavorited ? t("list.unpin") : t("list.pin")}
            aria-label={board.isFavorited ? t("list.unpin") : t("list.pin")}
            aria-pressed={!!board.isFavorited}
          >
            <Svg type="pin" width="16px" height="16px" />
          </button>
          {canManageBoard(board) && (
            <>
              <button
                type="button"
                className={aStyle.formCardIconBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  handleDuplicateBoard(board);
                }}
                title={t("list.duplicate")}
              >
                <Svg type="copy" width="16px" height="16px" />
              </button>
              <button
                type="button"
                className={aStyle.formCardIconBtn}
                onClick={(e) => {
                  e.stopPropagation();
                  handleManageBoard(board);
                }}
                title={t("list.manage")}
              >
                <Svg type="settings" width="16px" height="16px" />
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  const boardListContent = (
    <div style={{ paddingTop: 20 }}>
      <section className={aStyle.formSectionPanel}>
        <div className={aStyle.formSectionHeaderStatic}>
          <div className={aStyle.formSectionHeaderMain}>
            <h3 className={aStyle.formSectionTitle}>{t("list.title")}</h3>
            <span className={aStyle.formSectionCount}>
              {displayBoards.length}
            </span>
          </div>
          <div className={aStyle.formListToolbar}>
            {canCreateBoard && (
              <BoardStartMenu
                schoolId={currentSchool?._id}
                seasonId={currentSeasonId}
                className={bStyle.iconBtn}
                onCreated={() => setIsLoading(true)}
              />
            )}
            <FilterCollapseToggle
              open={filterBarOpen}
              onToggle={toggleFilterBar}
            />
            <button
              type="button"
              className={bStyle.iconBtn}
              onClick={() =>
                handleListViewModeChange(
                  boardListViewMode === "table" ? "gallery" : "table"
                )
              }
              title={
                boardListViewMode === "table"
                  ? t("list.viewGallery")
                  : t("list.viewTab")
              }
            >
              <Svg
                type={boardListViewMode === "table" ? "list" : "dashboard"}
                width="18px"
                height="18px"
              />
            </button>
          </div>
        </div>

        <div className={aStyle.formSectionBody}>
          <BoardListFilterBar
            keyword={boardKeyword}
            onKeywordChange={setBoardKeyword}
            sortBy={boardListSort}
            onSortByChange={handleBoardListSortChange}
            hasTodosOnly={hasTodosOnly}
            onHasTodosOnlyChange={setHasTodosOnly}
            scopeFilter={scopeFilter}
            onScopeFilterChange={setScopeFilter}
            boardTypeFilter={boardTypeFilter}
            onBoardTypeFilterChange={setBoardTypeFilter}
            linkFilter={linkFilter}
            onLinkFilterChange={setLinkFilter}
            counts={boardFilterCounts}
            onClear={clearBoardListFilters}
            open={filterBarOpen}
          />
          {isLoading ? (
            <div className={aStyle.emptyState}>{t("list.loading")}</div>
          ) : boardListViewMode === "table" ? (
            displayBoards.length > 0 ? (
              <div className={aStyle.formCardList}>
                {pinnedBoards.length > 0 && (
                  <div className={bStyle.boardListSection}>
                    <div
                      className={bStyle.boardListSectionHeader}
                      role="heading"
                      aria-level={4}
                    >
                      <span
                        className={bStyle.boardListSectionHeaderPin}
                        aria-hidden
                      >
                        <Svg type="pin" width="12px" height="12px" />
                      </span>
                      {t("list.pinned", { count: pinnedBoards.length })}
                    </div>
                    {pinnedBoards.map((board) =>
                      renderBoardListCard(board, true)
                    )}
                  </div>
                )}
                {unpinnedBoards.length > 0 && (
                  <div className={bStyle.boardListSection}>
                    {pinnedBoards.length > 0 && (
                      <div
                        className={bStyle.boardListSectionHeader}
                        role="heading"
                        aria-level={4}
                      >
                        {t("list.all", { count: unpinnedBoards.length })}
                      </div>
                    )}
                    {unpinnedBoards.map((board) =>
                      renderBoardListCard(board, false)
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className={aStyle.emptyState}>{emptyBoardMessage}</div>
            )
          ) : displayBoards.length > 0 ? (
            <BoardGalleryView
              boards={displayBoards}
              selectedBoard={null}
              onSelect={handleBoardClick}
              onTogglePin={handleTogglePin}
              onDuplicate={handleDuplicateBoard}
              onManage={handleManageBoard}
              canManageBoard={canManageBoard}
              todoCountByBoard={todoCountByBoard}
            />
          ) : (
            <div className={aStyle.emptyState}>{emptyBoardMessage}</div>
          )}
        </div>
      </section>
    </div>
  );

  const tabScreens: Record<TBoardListTab, React.ReactNode> = {
    boards: boardListContent,
    materials: <BoardsMaterials boards={boards} />,
    todos: (
      <BoardsActivityTodos
        items={todos}
        loading={todosLoading}
        onOpenTodo={handleOpenTodo}
        onGoToBoards={handleGoToBoardsTab}
      />
    ),
  };

  return (
    <>
      <div className={`${style.section} ${bStyle.page}`}>
        {/* 새 디자인: 탭 이름이 이미 '보드'라 페이지 제목은 뺀다 */}
        {!isModernStyle && (
          <div className={bStyle.header}>
            <div className={style.title} style={{ margin: 0 }}>
              {t("list.title")}
            </div>
          </div>
        )}

        {/* 기본 탭: 보드 (해시 있으면 해시 우선). 할 일은 나중에 채워진다. */}
        <Tab
          items={boardListTabKeys(driveEnabled).map((key) => listTab(key, tabScreens[key]))}
          align="flex-start"
          defaultTab={BOARD_LIST_TAB.boards}
          badges={tabBadges}
        />
      </div>

      <OutsideApproval />
      <TemplateLink onApplied={({ kind }) => kind === "board" && setIsLoading(true)} />
      {showBoardManagePopup && managingBoard && (
        <BoardManagePopup
          board={managingBoard}
          setState={setShowBoardManagePopup}
          onSuccess={() => setIsLoading(true)}
          onDuplicateRequest={() => {
            setShowBoardManagePopup(false);
            setDuplicatingBoard(managingBoard);
          }}
        />
      )}
      {duplicatingBoard && (
        <BoardDuplicateFlow
          sourceBoard={duplicatingBoard}
          setState={(open) => {
            if (!open) setDuplicatingBoard(null);
          }}
          onSuccess={() => setIsLoading(true)}
        />
      )}
    </>
  );
};

export default Boards;
