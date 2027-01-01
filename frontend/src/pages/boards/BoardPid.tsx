/**
 * @file Board Detail Page
 *
 * @author
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 */

import { useTranslation } from "react-i18next";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

import style from "style/pages/enrollment.module.scss";
import bStyle from "./boards.module.scss";

import Svg from "assets/svg/Svg";

import { TBoard } from "types/board";
import { isSchoolManager } from "utils/schoolManager";
import { resolveBoardCoverColor } from "utils/boardCoverColor";
import { getBoardCourseSurfacePath } from "utils/boardCoursePath";
import { approvalInsteadOfBoard } from "./outsideApprovalPath";
import { boardSchoolRedirectPath } from "./boardSchoolRedirectPath";

import BoardManagePopup from "./popup/BoardManage";
import BoardDuplicateFlow from "./popup/BoardDuplicateFlow";
import UserListPopup from "./popup/UserListPopup";
import AltBoardView from "./altBoard/AltBoardView";
import {
  BOARD_TAB,
  LEGACY_RECORDS_HASH,
  TBoardTab,
  boardTabOf,
  courseBoardTabName,
} from "utils/boardTabs";
import { BoardMaterialsMenuItem } from "./boardMaterialsLink";

/** 해시가 가리키는 보드 탭. 새 키·옛 이름 둘 다 받고, 레거시 #기록은 활동으로 본다(기록 탭 제거 호환). */
const normalizeCourseSurface = (hash: string): TBoardTab | null => {
  if (hash === LEGACY_RECORDS_HASH) return BOARD_TAB.activities;
  return boardTabOf(hash);
};


const BoardPid = () => {
  const { t } = useTranslation("boards");
  const navigate = useAppNavigate();
  const location = useLocation();
  const { academyId, schoolId: urlSchoolId, boardId } = useParams<{
    academyId: string;
    schoolId: string;
    boardId: string;
  }>();
  const [searchParams] = useSearchParams();
  const { currentUser, currentRegistration, currentSchool } = useAuth();
  const { BoardAPI } = useAPIv2();

  const [board, setBoard] = useState<TBoard | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showManagePopup, setShowManagePopup] = useState(false);
  const [showMemberListPopup, setShowMemberListPopup] = useState(false);
  const [showDuplicateFlow, setShowDuplicateFlow] = useState(false);
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false);
  const headerMenuRef = useRef<HTMLDivElement | null>(null);

  const isManager = isSchoolManager(
    currentUser,
    board?.school || board?.schoolId || currentSchool?._id
  );

  const canManageBoard = (b: TBoard) => {
    if (isSchoolManager(currentUser, b.school || b.schoolId)) return true;
    if (b.creator && String(b.creator) === String(currentUser?._id)) {
      return true;
    }
    const uid = currentUser?._id ? String(currentUser._id) : "";
    if (uid && b.altBoardRole?.[uid] === "admin") return true;
    return false;
  };

  // 보드 정보 로드
  useEffect(() => {
    if (!boardId) {
      navigate("/boards", { replace: true });
      return;
    }

    setIsLoading(true);
    BoardAPI.RBoard({ params: { _id: boardId } })
      .then(({ board }) => {
        const redirectTo = boardSchoolRedirectPath({
          academyId,
          urlSchoolId,
          boardSchoolId: board.schoolId,
          boardId,
          search: location.search,
          hash: location.hash,
        });
        if (redirectTo) {
          navigate(redirectTo, { replace: true });
          return;
        }
        setBoard(board);
        setIsLoading(false);
      })
      .catch((err) => {
        const approval = approvalInsteadOfBoard(err?.response?.status, boardId, location.search);
        if (approval) {
          navigate(approval, { replace: true });
          return;
        }
        ALERT_ERROR(err);
        navigate("/boards", { replace: true });
      });
  }, [boardId, academyId, urlSchoolId]);

  // Alter가 확인 카드로 보드 이름·보기·구성원을 바꾸면 보드 정보를 조용히 다시 읽는다.
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    if (!boardId) return;
    BoardAPI.RBoard({ params: { _id: boardId } })
      .then(({ board: fresh }) => setBoard(fresh))
      .catch(() => {});
  };
  useEffect(() => onAlterRefresh("boards", () => alterRefreshRef.current()), []);

  // 수업 연결 보드의 정식 화면은 수업 상세 — query(boardChatRoom 등)·해시 보존
  // boardChatRoom이 있어도 보드 UI를 띄우지 않고 바로 수업으로 보낸다(채팅→계획서 경합 방지).
  useEffect(() => {
    if (!board) return;
    if (
      searchParams.has("form") ||
      searchParams.has("sheet") ||
      searchParams.has("approval") ||
      searchParams.has("row")
    ) {
      return;
    }
    let hash = "";
    try {
      hash = decodeURIComponent(location.hash.replace(/^#/, ""));
    } catch {
      hash = location.hash.replace(/^#/, "");
    }
    const surface = courseBoardTabName(
      normalizeCourseSurface(hash) ??
        (searchParams.has("boardChatRoom") ? BOARD_TAB.chat : BOARD_TAB.activities)
    );
    const coursePath = getBoardCourseSurfacePath(board, surface);
    if (coursePath) {
      const [pathOnly, hashPart] = coursePath.split("#");
      navigate(
        {
          pathname: pathOnly,
          search: searchParams.toString()
            ? `?${searchParams.toString()}`
            : "",
          hash: hashPart || surface,
        },
        { replace: true }
      );
    }
  }, [board, searchParams, location.hash, navigate]);

  const handleLeaveBoard = async () => {
    if (!board) return;
    if (!window.confirm(t("detail.leaveConfirm"))) return;
    try {
      await BoardAPI.DBoardLeave({ params: { _id: board._id } });
      alert(t("detail.left"));
      navigate("/boards");
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (!headerMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (
        headerMenuRef.current &&
        !headerMenuRef.current.contains(e.target as Node)
      ) {
        setHeaderMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [headerMenuOpen]);

  const shouldStayOnBoard =
    searchParams.has("form") ||
    searchParams.has("sheet") ||
    searchParams.has("approval") ||
    searchParams.has("row");
  const courseRedirectSurface = (() => {
    let hash = "";
    try {
      hash = decodeURIComponent(location.hash.replace(/^#/, ""));
    } catch {
      hash = location.hash.replace(/^#/, "");
    }
    const normalized = normalizeCourseSurface(hash);
    if (normalized) return courseBoardTabName(normalized);
    if (searchParams.has("boardChatRoom")) return courseBoardTabName(BOARD_TAB.chat);
    return courseBoardTabName(BOARD_TAB.activities);
  })();
  const courseRedirectPath =
    board && !shouldStayOnBoard
      ? getBoardCourseSurfacePath(board, courseRedirectSurface)
      : null;

  // 수업으로 보내는 동안 보드 UI 플래시 방지
  if (isLoading || !board || courseRedirectPath) return null;

  const boardColor = resolveBoardCoverColor(
    board.coverColor,
    board._id || board.name
  );

  return (
    <>
      <div
        className={`${style.section} ${bStyle.page}`}
        // 활동 기록이 화면을 채울 때 머리를 접는 자리 (sheetFrame.module.scss)
        data-fill-page=""
        // 새 디자인 스타일: 머리 띠·활동 편집 강조를 보드 색으로 칠할 때 씀
        style={{ "--board-color": boardColor } as CSSProperties}
      >
        <div className={bStyle.detailHeader} data-fill-hide="">
          <div className={bStyle.detailHeaderLeft}>
            <button
              className={bStyle.iconBtn}
              onClick={() => navigate("/boards")}
              title={t("detail.backToList")}
            >
              <Svg type="chevronLeft" width="20px" height="20px" />
            </button>
            <div className={bStyle.detailTitleWrap}>
              <div
                className={style.title}
                style={{
                  margin: 0,
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <div
                  className={bStyle.boardColorDot}
                  style={{
                    backgroundColor: boardColor,
                    width: "12px",
                    height: "12px",
                  }}
                />
                {board.name}
              </div>
              {board.description && (
                <p className={bStyle.detailDescription}>
                  {board.description}
                </p>
              )}
              {(board.syllabus || board.syllabusMeta) && (
                <div className={bStyle.syllabusLinkBanner}>
                  <span>
                    {t("detail.courseBanner", {
                      title: board.syllabusMeta?.classTitle || board.name,
                    })}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className={bStyle.detailHeaderRight}>
            <div className={bStyle.headerMenu} ref={headerMenuRef}>
              <button
                type="button"
                className={bStyle.iconBtn}
                title={t("detail.more")}
                aria-label={t("detail.more")}
                aria-expanded={headerMenuOpen}
                aria-haspopup="menu"
                onClick={() => setHeaderMenuOpen((v) => !v)}
              >
                <Svg type="verticalDots" width="18px" height="18px" />
              </button>
              {headerMenuOpen && (
                <div className={bStyle.headerActionMenu} role="menu">
                  <button
                    type="button"
                    className={bStyle.headerActionItem}
                    role="menuitem"
                    onClick={() => {
                      setHeaderMenuOpen(false);
                      setShowMemberListPopup(true);
                    }}
                  >
                    <Svg type="users" width="16px" height="16px" />
                    {t("detail.members")}
                  </button>
                  <BoardMaterialsMenuItem boardId={board._id} onPick={() => setHeaderMenuOpen(false)} />
                  {canManageBoard(board) && (
                    <button
                      type="button"
                      className={bStyle.headerActionItem}
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        setShowManagePopup(true);
                      }}
                    >
                      <Svg type="settings" width="16px" height="16px" />
                      {t("detail.manage")}
                    </button>
                  )}
                  {!canManageBoard(board) && !board.isDefault && (
                    <button
                      type="button"
                      className={`${bStyle.headerActionItem} ${bStyle.headerActionItemDanger}`}
                      role="menuitem"
                      onClick={() => {
                        setHeaderMenuOpen(false);
                        handleLeaveBoard();
                      }}
                    >
                      <Svg type="logout" width="16px" height="16px" />
                      {t("detail.leave")}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <AltBoardView board={board} />
      </div>

      {/* 팝업 */}
      {showManagePopup && (
        <BoardManagePopup
          board={board}
          setState={setShowManagePopup}
          onSuccess={() => {
            BoardAPI.RBoard({ params: { _id: board._id } })
              .then(({ board: updated }) => {
                setBoard(updated);
              })
              .catch(ALERT_ERROR);
          }}
          onDeleted={() => navigate("/boards")}
          onDuplicateRequest={() => {
            setShowManagePopup(false);
            setShowDuplicateFlow(true);
          }}
        />
      )}
      {showDuplicateFlow && (
        <BoardDuplicateFlow
          sourceBoard={board}
          setState={setShowDuplicateFlow}
          onSuccess={() => navigate("/boards")}
        />
      )}

      {showMemberListPopup && (
        <UserListPopup
          title={t("detail.members")}
          setState={setShowMemberListPopup}
          fetchUsers={() =>
            BoardAPI.RBoardMemberList({
              params: { _id: board._id },
              query: { season: currentRegistration?.season },
            })
          }
        />
      )}
    </>
  );
};

export default BoardPid;
