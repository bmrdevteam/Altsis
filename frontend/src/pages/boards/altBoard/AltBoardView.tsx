import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from "react";
import { useSearchParams, useLocation } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import { TBoard } from "types/board";
import { TAltForm } from "types/altForm";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import { canManageActivities } from "utils/boardAccess";
import { isMaker } from "utils/duty";
import { isSchoolManager } from "utils/schoolManager";
import { useAppPrefix } from "hooks/useAppPrefix";
import { useAppNavigate } from "hooks/useAppNavigate";
import { copyClipBoard } from "functions/functions";
import Tab from "components/tab/Tab";
import { TabItem } from "components/tab/tabItems";
import { useTranslation } from "react-i18next";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import AltFormList from "./AltFormList";
import BoardDrive from "components/drive/BoardDrive";
import useDriveEnabled from "components/drive/useDriveEnabled";
import { useBoardTabFromUrl } from "./useBoardTabFromUrl";
import AltFormBuilder from "./AltFormBuilder";
import AltFormRenderer from "./AltFormRenderer";
import AltSheetView from "./AltSheetView";
import AltDocsView from "./AltDocsView";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import BoardChatContainer from "./BoardChatContainer";
import BoardChatFrame from "./BoardChatFrame";
import {
  isBoardAppActivity,
  withoutBoardAppActivities,
} from "./boardAppVisibility";
import { useTheme } from "contexts/themeContext";
import style from "./altBoard.module.scss";
import { markAllBoardChatRoomsRead } from "utils/markAllBoardChatRoomsRead";
import {
  canViewAllRowsForm,
  getMyAltBoardRole,
  owesForm,
} from "./formAccess";
import { shouldShowUnsubmittedTodoForm } from "./weekdaySchedule";
import { boardActivitySnapshot, boardAlterLabel } from "./boardAlterContext";
import { boardBadgeTotal, isQuietNewMessage } from "./boardChatWorkspace";
import {
  ACTIVITY_PARAMS,
  getActivityBackNav,
  getActivityOpenNav,
  isActivityListUrl,
  removeHiddenActivityParams,
  removeParams,
} from "./activityHistory";
import type { TOpenActivity } from "./carry/openActivity";
import { TFormViewMode, urlModeToViewMode, viewModeToUrlMode } from "./reuseResponseDraft";

import {
  BOARD_TAB,
  BOARD_TAB_LEGACY_NAME,
  LEGACY_RECORDS_HASH,
  TAltBoardSurface,
  TBoardTab,
  boardTabOf,
  boardTabOfHash,
} from "utils/boardTabs";
import { useBoardActivityHash } from "./useBoardActivityHash";
import { useBoardTodoCounts } from "./useBoardTodoCounts";
import { useTodosVersion } from "pages/boards/schoolTodosCache";

export type { TAltBoardSurface };

type Props = {
  board: TBoard;
  embedded?: boolean; // true when rendered inside another page (e.g. course tab)
  /** 수업 탭 평탄화: 지정 시 내부 Tab 없이 해당 표면만 렌더 */
  surface?: TAltBoardSurface;
};

const AltBoardView = ({ board, embedded, surface }: Props) => {
  const { t } = useTranslation("boards");
  const { currentUser, currentSchool, currentRegistration } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  const { AltFormAPI, BoardChatAPI, PostAPI } = useAPIv2();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const prefix = useAppPrefix();
  const navigate = useAppNavigate();

  // 비동기 응답·콜백에서 "지금" 주소를 읽기 위한 참조.
  // useSearchParams의 setSearchParams(fn)는 만든 때의 주소를 기준으로 덮어써서,
  // 뒤로 간 뒤 늦게 도착한 응답이 이전 양식 주소를 되살릴 수 있다.
  const liveLocationRef = useRef(location);
  liveLocationRef.current = location;
  const liveNavigateRef = useRef(navigate);
  liveNavigateRef.current = navigate;

  /** 지금 주소의 파라미터를 고친다. 바뀐 것이 없으면 주소를 건드리지 않는다. */
  const updateLiveSearchParams = useCallback(
    (mutate: (params: URLSearchParams) => boolean) => {
      const loc = liveLocationRef.current;
      const params = new URLSearchParams(loc.search);
      if (!mutate(params)) return;
      const qs = params.toString();
      liveNavigateRef.current(
        `${loc.pathname}${qs ? `?${qs}` : ""}${loc.hash}`,
        { replace: true, state: loc.state }
      );
    },
    []
  );

  const [forms, setForms] = useState<TAltForm[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [linkCopiedMessage, setLinkCopiedMessage] = useState<string | null>(
    null
  );

  // 탭 뱃지
  const [chatUnreadCount, setChatUnreadCount] = useState(0);
  const [docsUnreadCount, setDocsUnreadCount] = useState(0);
  const { pendingApprovalCount, setPendingApprovalCount, gradeTodoCount, setGradeTodoCount, reload: loadPendingApprovals } = useBoardTodoCounts(board._id); // 결재·채점 대기 한곳에서(#2663)
  const activeTabRef = useRef<string>("");
  /** Alter에 "지금 연 보드"를 알릴 때 채팅 탭은 제외(채팅 탭이 따로 알린다). */
  const [visibleTab, setVisibleTab] = useState<string>("");
  /** 채팅 탭 읽음 후, 늦은 rooms 응답이 뱃지를 다시 올리지 못하게 */
  const chatReadEpochRef = useRef(0);

  const schoolRole = currentRegistration?.role || null;
  const myRole = getMyAltBoardRole(board, currentUser, schoolRole);
  const schoolMgr = isSchoolManager(
    currentUser,
    board.school || board.schoolId
  );

  const canManage = canManageActivities(board, currentUser, schoolRole);
  const canDeleteAnyRow = myRole === "admin" || schoolMgr;

  // 채팅 활성화 여부 (학교 + 아카데미 + 보드 수준 모두 확인)
  const isChatEnabled =
    currentSchool?.chatEnabled !== false &&
    currentSchool?.academyFeatures?.chatEnabled !== false &&
    board.chatEnabled !== false;

  // 특정 양식의 수정/삭제 가능 여부 (작성자 본인, 보드 admin, 시스템 manager)
  const canModifyForm = (form: TAltForm) => {
    if (!currentUser) return false;
    if (myRole === "admin") return true;
    if (schoolMgr) return true;
    return isMaker(currentUser, form.creator);
  };

  const canViewAllRowsForForm = (form: TAltForm) => {
    if (!currentUser) return false;
    return canViewAllRowsForm(
      form,
      board,
      currentUser,
      myRole,
      schoolRole
    );
  };
  const [builderFormId, setBuilderFormId] = useState<string | null>(null);
  const [rendererFormId, setRendererFormId] = useState<string | null>(null);
  const [reuseSeed, setReuseSeed] = useState<{
    formId: string;
    data: Record<string, any>;
    notice: string | null;
  } | null>(null);
  /** embedded일 때 URL 없이 작성/내 응답 구분 */
  const [embeddedRendererMode, setEmbeddedRendererMode] =
    useState<TFormViewMode>("compose");
  /** embedded일 때 URL 없이 시트(응답 기록) 열기 */
  const [embeddedSheetFormId, setEmbeddedSheetFormId] = useState<string | null>(
    null
  );

  // URL search params (only used in standalone mode)
  const urlFormId = embedded ? null : searchParams.get("form");
  const urlSheetId = embedded ? null : searchParams.get("sheet");
  const urlMode = embedded ? null : searchParams.get("mode");
  const urlApprovalRowId = embedded ? null : searchParams.get("approval");
  const [embeddedOpening, setEmbeddedOpening] = useState<TOpenActivity | null>(null);
  const urlRowId = embedded ? embeddedOpening?.row ?? null : searchParams.get("row");
  const urlFrom = embedded ? embeddedOpening?.from ?? null : searchParams.get("from");
  const urlEdit = !embedded && searchParams.get("edit") === "1";
  const activeSheetFormId = embedded ? embeddedSheetFormId : urlSheetId;

  /** silent: Alter가 저장한 뒤처럼 목록을 비우지 않고 조용히 다시 읽을 때 */
  const [loadFailed, setLoadFailed] = useState(false);
  const loadForms = (silent = false) => {
    if (!silent) setIsLoading(true);
    setLoadFailed(false);
    AltFormAPI.RAltForms({ query: { board: board._id } })
      .then(({ forms: loaded }) => {
        const hiddenIds = new Set(
          loaded.filter(isBoardAppActivity).map((form) => form._id)
        );
        setForms(withoutBoardAppActivities(loaded));
        setIsLoading(false);
        if (embedded || hiddenIds.size === 0) return;
        updateLiveSearchParams((params) => removeHiddenActivityParams(params, hiddenIds));
      })
      .catch(() => { setLoadFailed(true); setIsLoading(false); }); // 비어 있는 것과 불러오지 못한 것을 가른다(#2636). 본 목록은 지우지 않는다
  };

  const loadDocsUnread = useCallback(() => {
    PostAPI.RPostUnreadCount({ query: { board: board._id } }).then(({ count }) => setDocsUnreadCount(count)).catch(() => setDocsUnreadCount(0));
  }, [board._id]);


  // Alter가 확인 카드로 활동을 만들거나 고치고, 결재를 처리하면 활동 목록과 결재 수를 다시 읽는다.
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    loadForms(true);
    loadPendingApprovals();
    loadDocsUnread();
  };
  useEffect(() => onAlterRefresh("boards", () => alterRefreshRef.current()), []);

  // 응답을 내거나 지우면 「활동」 탭의 미제출 수도 바로 맞춘다.
  const todosVersion = useTodosVersion();
  useEffect(() => {
    if (todosVersion > 0) loadForms(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 할 일 신호가 올 때만
  }, [todosVersion]);

  // 채팅을 연 순간: 늦게 온 첫 로드가 뱃지를 되살리지 않게 하고, 모든 방을 읽음 처리한다.
  const openChat = () => {
    chatReadEpochRef.current += 1;
    setChatUnreadCount(0);
    markAllBoardChatRoomsRead({
      listRooms: () => BoardChatAPI.RBoardChatRooms({ params: { boardId: board._id } }),
      markRoomRead: (roomId) => BoardChatAPI.UBoardChatRead({ params: { boardId: board._id, roomId } }),
    }).catch(() => {});
  };

  // surface 모드: 해당 탭에 필요한 데이터만 1회 로드 (중복 RAltForms 방지)
  useEffect(() => {
    if (surface) {
      activeTabRef.current = surface;
      if (surface === BOARD_TAB.activities) {
        loadForms();
        loadPendingApprovals();
      } else if (surface === BOARD_TAB.docs) {
        loadDocsUnread();
      } else if (surface === BOARD_TAB.chat) {
        openChat();
      }
      return;
    }
    loadForms();
    loadDocsUnread();
    loadPendingApprovals();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once per board/surface
  }, [board._id, surface]);

  // 활동 뱃지: 필수·미제출 + 승인/승인진행 + 채점 대기 (할 일 칩과 동일 구성)
  const activityBadgeCount = (() => {
    const now = new Date();
    const unsubmitted = forms.filter((f) => {
      if (!owesForm(f, currentUser, myRole, schoolRole, board.school || board.schoolId)) return false;
      return shouldShowUnsubmittedTodoForm(f, now);
    }).length;
    return unsubmitted + pendingApprovalCount + gradeTodoCount;
  })();

  // 채팅 뱃지: 초기 unread count 로드 + 소켓 리스너
  useEffect(() => {
    if (!currentUser || !board._id || !isChatEnabled) return;
    // 수업 탭에서 뱃지는 useAltBoardBadges가 담당 → surface 모드에선 소켓 생략
    if (surface) return;

    let cancelled = false;
    const epochAtStart = chatReadEpochRef.current;

    // 초기 unread count (전체 + 주제방 합산)
    BoardChatAPI.RBoardChatRooms({ params: { boardId: board._id } })
      .then(({ rooms }) => {
        if (cancelled) return;
        if (chatReadEpochRef.current !== epochAtStart) return;
        if (activeTabRef.current === BOARD_TAB.chat) {
          setChatUnreadCount(0);
          return;
        }
        const total = boardBadgeTotal(rooms);
        if (total) setChatUnreadCount(total);
      })
      .catch(() => {});

    // 소켓 연결
    const socket = io(
      process.env.REACT_APP_SERVER_URL || window.location.origin,
      { path: "/io/chat", withCredentials: true }
    );

    socket.on("connect", () => {
      socket.emit("join", {
        academyId: currentUser.academyId,
        userId: currentUser.userId,
      });
    });

    socket.on("new_message", (data: { boardId?: string; muted?: boolean; message?: { content: string } }) => {
      if (data.boardId === board._id && activeTabRef.current !== BOARD_TAB.chat && !isQuietNewMessage(data, currentUser?.userName)) {
        setChatUnreadCount((prev) => prev + 1);
      }
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
  }, [
    currentUser?.academyId,
    currentUser?.userId,
    board._id,
    isChatEnabled,
    surface,
  ]);

  const handleTabChange = useCallback((tabKey: string) => {
    activeTabRef.current = tabKey;
    setVisibleTab(tabKey);
    if (tabKey === BOARD_TAB.chat) {
      openChat();
    }
    if (tabKey === BOARD_TAB.docs) {
      loadDocsUnread();
    }
    if (tabKey === BOARD_TAB.activities) {
      loadForms();
      loadPendingApprovals();
    }
  }, [board._id, loadDocsUnread, loadPendingApprovals]);
  // 알림 링크·새로고침처럼 탭을 누르지 않고 주소로 연 채팅도 누른 것과 같이 처리한다.
  const driveEnabled = useDriveEnabled();
  const urlTabs: TBoardTab[] = [
    BOARD_TAB.activities,
    BOARD_TAB.docs,
    ...(isChatEnabled ? [BOARD_TAB.chat] : []),
    ...(driveEnabled ? [BOARD_TAB.materials] : []),
  ];
  useBoardTabFromUrl({ enabled: !embedded && !surface, tabs: urlTabs, activeTabRef, onTabChange: handleTabChange });

  // 예전 앱 주소(?app=)는 활동 목록으로 되돌린다. 기록은 지우지 않는다.
  useEffect(() => {
    if (embedded || !searchParams.has("app")) return;
    updateLiveSearchParams((params) => removeParams(params, ["app"]));
  }, [embedded, searchParams, updateLiveSearchParams]);

  // URL → State 동기화: ?form=<id>&mode=<respond|drafts|responses|edit> 처리
  useEffect(() => {
    if (isLoading || !urlFormId) return;

    if (urlFormId === "new" && canManage) {
      setBuilderFormId("new");
      setRendererFormId(null);
      return;
    }

    const targetForm = forms.find((f) => f._id === urlFormId);
    if (targetForm) {
      if (
        urlMode === "respond" ||
        urlMode === "drafts" ||
        urlMode === "responses"
      ) {
        // 응답 작성 / 임시 저장 / 내 응답
        setRendererFormId(urlFormId);
        setBuilderFormId(null);
      } else if (canModifyForm(targetForm)) {
        setBuilderFormId(urlFormId);
        setRendererFormId(null);
      } else {
        setRendererFormId(urlFormId);
        setBuilderFormId(null);
      }
    } else if (
      // 방금 저장한 비공개 양식 등은 목록에 아직 없을 수 있음 → 이미 빌더에 열린 경우만 유지
      (urlMode === "edit" || !urlMode) &&
      canManage &&
      builderFormId === urlFormId
    ) {
      setBuilderFormId(urlFormId);
      setRendererFormId(null);
    } else {
      // 잘못된 formId — 파라미터 제거
      updateLiveSearchParams((params) =>
        removeParams(params, ["form", "mode", "row", "from"])
      );
    }
  }, [isLoading, urlFormId, urlMode, forms, canManage, builderFormId]);

  // 뒤로 단추 등으로 주소에서 ?form= 이 빠지면 열려 있던 양식 화면을 닫고, 닫힌 화면에서 바꾼 것(공개·이름)을 목록이 다시 읽는다.
  // 「활동」 단추로 돌아올 때만 읽어, 브라우저 뒤로 가기로 오면 옛 공개 상태가 보였다(#2752).
  useEffect(() => {
    if (embedded || urlFormId || (builderFormId == null && rendererFormId == null)) return;
    setBuilderFormId(null);
    setRendererFormId(null);
    loadForms(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소가 바뀔 때만
  }, [embedded, urlFormId]);

  // 옛 해시(#양식·#기록)와 해시 없는 활동 딥링크를 활동 탭 주소로 맞춘다.
  useBoardActivityHash({ embedded: !!embedded, boardId: board._id });

  // 탭 전환 시 활동 전용 파라미터·로컬 상태 정리 (standalone only)
  // 시트/양식은 #활동에서만 유지 — #기록 리다이렉트 이후에 동작
  useEffect(() => {
    if (embedded) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (hash === LEGACY_RECORDS_HASH) return; // 호환 redirect 대기
    if (!hash || boardTabOf(hash) === BOARD_TAB.activities) return;
    // 해시(누른 탭)는 그대로 두고 활동 파라미터만 지운다(#2574).
    updateLiveSearchParams((params) => removeParams(params, ACTIVITY_PARAMS));
    setBuilderFormId((prev) => (prev == null ? prev : null));
    setRendererFormId((prev) => (prev == null ? prev : null));
    setEmbeddedSheetFormId((prev) => (prev == null ? prev : null));
  }, [location.hash, embedded, searchParams, updateLiveSearchParams]);

  // 상세 화면을 열거나 상세 화면 안에서 주소를 바꾼다 (규칙: activityHistory.ts)
  const navigateActivity = (to: string) => {
    if (embedded) return;
    navigate(
      to,
      getActivityOpenNav(isActivityListUrl(searchParams), location.state)
    );
  };

  // 상세 화면에서 활동 목록으로 돌아간다
  const navigateBackToActivityList = () => {
    if (embedded) return;
    if (getActivityBackNav(location.state) === "pop") {
      navigate(-1);
      return;
    }
    navigate(`/boards/${board._id}#${BOARD_TAB.activities}`, { replace: true });
  };

  // Form builder 열기
  const handleOpenBuilder = (formId?: string) => {
    const id = formId || "new";
    setReuseSeed(null);
    setBuilderFormId(id);
    setRendererFormId(null);
    setEmbeddedSheetFormId(null);
    navigateActivity(`/boards/${board._id}?form=${id}&mode=edit#${BOARD_TAB.activities}`);
  };

  // Form renderer 열기 (작성)
  const handleOpenRenderer = (formId: string) => {
    setEmbeddedOpening(null);
    setReuseSeed(null);
    setRendererFormId(formId);
    setBuilderFormId(null);
    setEmbeddedSheetFormId(null);
    setEmbeddedRendererMode("compose");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=respond#${BOARD_TAB.activities}`);
  };

  /** 이어 쓰기: 같은 보드의 다음 활동이나 앞 응답을 연다 */
  const handleOpenLinked = (formId: string, opening: TOpenActivity) => {
    setReuseSeed(null);
    setRendererFormId(formId);
    setEmbeddedOpening(opening);
    setEmbeddedRendererMode(urlModeToViewMode(opening.mode));
    const extra = (["row", "from"] as const).map((key) => (opening[key] ? `&${key}=${opening[key]}` : "")).join("");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=${opening.mode}${extra}#${BOARD_TAB.activities}`);
  };

  const handleOpenDrafts = (formId: string) => {
    handleOpenRenderer(formId);
  };

  // 문서 보기의 내용으로 새 응답 작성 화면을 연다
  const handleReuseDocument = (
    formId: string,
    data: Record<string, any>,
    notice: string | null
  ) => {
    setReuseSeed({ formId, data, notice });
    setRendererFormId(formId);
    setBuilderFormId(null);
    setEmbeddedSheetFormId(null);
    setEmbeddedRendererMode("compose");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=respond#${BOARD_TAB.activities}`);
  };

  // 작성 화면을 벗어나면 문서 재사용 초안을 버린다.
  // 같은 양식을 나중에 다시 열 때 이전 문서 내용이 붙지 않게 한다.
  useEffect(() => {
    if (!reuseSeed) return;
    if (rendererFormId === reuseSeed.formId) return;
    setReuseSeed(null);
  }, [rendererFormId, reuseSeed]);

  // 내 응답 개별 보기
  const handleOpenMyResponses = (formId: string) => {
    setEmbeddedOpening(null);
    setReuseSeed(null);
    setRendererFormId(formId);
    setBuilderFormId(null);
    setEmbeddedSheetFormId(null);
    setEmbeddedRendererMode("review");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=responses#${BOARD_TAB.activities}`);
  };

  const handleRendererViewModeChange = (mode: TFormViewMode) => {
    setEmbeddedRendererMode(mode);
    if (embedded || !rendererFormId) return;
    navigateActivity(
      `/boards/${board._id}?form=${rendererFormId}&mode=${viewModeToUrlMode(
        mode
      )}#${BOARD_TAB.activities}`
    );
  };

  // 빌더/렌더러에서 활동 탭으로 복귀
  const handleBackToList = () => {
    setReuseSeed(null);
    if (embedded) {
      setBuilderFormId(null);
      setRendererFormId(null);
    } else {
      // 화면은 주소를 따라 아래 효과에서 닫는다. 여기서 먼저 닫으면
      // 주소가 바뀌기 전에 주소→화면 동기화가 양식을 다시 열 수 있다.
      navigateBackToActivityList();
    }
    loadForms();
  };

  // 시트 상세에서 활동 탭으로 복귀
  const handleBackToSheetList = () => {
    setEmbeddedSheetFormId(null);
    loadForms();
    navigateBackToActivityList();
  };

  // 상세 화면에서 켜진 「활동」 탭을 다시 누르면 목록으로 돌아간다.
  const handleTabReselect = (tabKey: string) => {
    if (tabKey !== BOARD_TAB.activities || isActivityListUrl(searchParams)) return;
    if (urlSheetId) handleBackToSheetList();
    else handleBackToList();
  };

  const clearFormUnread = useCallback((formId: string) => {
    setForms((prev) =>
      prev.map((f) =>
        f._id === formId ? { ...f, unreadResponseCount: 0 } : f
      )
    );
  }, []);

  // 시트(응답 기록) 열기 — 활동에서 진입
  const handleOpenSheet = (formId: string) => {
    if (embedded) {
      setEmbeddedSheetFormId(formId);
      setBuilderFormId(null);
      setRendererFormId(null);
      return;
    }
    navigateActivity(`/boards/${board._id}?sheet=${formId}#${BOARD_TAB.activities}`);
  };

  const consumeSheetEditQuery = useCallback(() => {
    if (embedded) return;
    updateLiveSearchParams((params) => {
      if (!params.has("edit")) return false;
      params.delete("edit");
      return true;
    });
  }, [embedded, updateLiveSearchParams]);

  const handleFormClick = (form: TAltForm) => {
    if (canModifyForm(form)) {
      handleOpenBuilder(form._id);
    } else {
      handleOpenRenderer(form._id);
    }
  };

  // 링크 복사 핸들러
  const handleCopyFormLink = (formId: string) => {
    const url = `${window.location.origin}${prefix}/boards/${board._id}?form=${formId}`;
    copyClipBoard(url).then((result) => {
      setLinkCopiedMessage(
        typeof result === "string"
          ? t("view.formLinkCopied")
          : t("view.linkCopyFailed")
      );
    });
  };

  const handleCopySheetLink = (formId: string) => {
    const url = `${window.location.origin}${prefix}/boards/${board._id}?sheet=${formId}#${BOARD_TAB.activities}`;
    copyClipBoard(url).then((result) => {
      setLinkCopiedMessage(
        typeof result === "string"
          ? t("view.sheetLinkCopied")
          : t("view.linkCopyFailed")
      );
    });
  };

  const linkCopiedPopup = linkCopiedMessage ? (
    <Popup
      title={t("view.notice")}
      setState={(v: boolean) => {
        if (!v) setLinkCopiedMessage(null);
      }}
      closeBtn
      style={{ maxWidth: "360px", width: "100%" }}
      footer={
        <Button type="ghost" onClick={() => setLinkCopiedMessage(null)}>
          {t("view.confirm")}
        </Button>
      }
    >
      <div style={{ padding: "8px 4px", lineHeight: 1.6 }}>
        {linkCopiedMessage}
      </div>
    </Popup>
  ) : null;

  // 문서 탭이 보이는 중인지: 누른 탭, 또는 주소의 #문서로 바로 연 때(탭을 누르지 않으면 visibleTab이 비어 있다).
  const docsShown =
    visibleTab === BOARD_TAB.docs ||
    (!embedded && !visibleTab && boardTabOfHash(location.hash) === BOARD_TAB.docs);

  // 보드 목록 화면: Alter 에이전트가 "이 보드"를 지금 연 보드로 고르게 알린다.
  // 활동 작성·응답·기록·채팅·문서 탭은 그 화면이 자기 문맥(보드 id 포함)을 따로 알린다.
  // 수업 화면에 끼운 탭(surface)은 그 탭이 보이는 탭이다. 문서·채팅 탭에서 보드 문맥이
  // 문서함·채팅 문맥을 덮어 「보드」로 보였다(#708). 활동 탭은 「수업명 · 활동」으로 보인다.
  const shownTab = surface || visibleTab;
  useRegisterAlterSnapshot({
    enabled:
      !!board._id &&
      shownTab !== BOARD_TAB.chat &&
      shownTab !== BOARD_TAB.docs &&
      !docsShown &&
      !builderFormId &&
      !rendererFormId &&
      !activeSheetFormId,
    pageType: "board",
    label: boardAlterLabel(board.name, surface === BOARD_TAB.activities),
    boardId: board._id,
    boardName: board.name,
    getChatSnapshot: () => boardActivitySnapshot(board.name, forms, !!surface),
  });

  const rendererMode = embedded
    ? embeddedRendererMode
    : urlModeToViewMode(urlMode);
  /**
   * 그릴 양식 화면. 주소가 있는 화면에서는 주소가 가리키는 양식만 그린다: 목록 주소로 바뀐 뒤에도 한 번 더 그리면
   * 빠진 mode를 「작성」으로 읽은 양식 화면이 낸 응답을 다시 열며 주소를 되돌려, 목록으로 나갈 수 없었다.
   */
  const shownRendererFormId = embedded || rendererFormId === urlFormId ? rendererFormId : null;

  const renderActivityPanel = () => {
    let content: ReactNode;

    if (builderFormId) {
      content = (
        <AltFormBuilder
          board={board}
          formId={builderFormId === "new" ? undefined : builderFormId}
          onBack={handleBackToList}
          onRespondForm={handleOpenRenderer}
          onCopyFormLink={handleCopyFormLink}
          onFormCreated={(id) => {
            setBuilderFormId(id);
            loadForms();
            if (!embedded) {
              navigateActivity(`/boards/${board._id}?form=${id}&mode=edit#${BOARD_TAB.activities}`);
            }
          }}
        />
      );
    } else if (shownRendererFormId) {
      content = (
        <AltFormRenderer
          // 같은 양식에서 작성/내 응답만 바꿀 때는 초안(재사용·수정)을 유지
          key={shownRendererFormId}
          board={board}
          formId={shownRendererFormId}
          onBack={handleBackToList}
          initialViewMode={rendererMode}
          initialReviewRowId={urlRowId}
          initialFrom={urlFrom}
          onOpenLinked={handleOpenLinked}
          onViewModeChange={handleRendererViewModeChange}
          initialReuseData={
            reuseSeed?.formId === shownRendererFormId ? reuseSeed.data : null
          }
          initialReuseNotice={
            reuseSeed?.formId === shownRendererFormId ? reuseSeed.notice : null
          }
        />
      );
    } else if (activeSheetFormId) {
      content = !myRole && !canManage ? (
        <div className={style.emptyState}>
          {t("view.noSheetAccess")}
        </div>
      ) : isLoading && forms.length === 0 ? (
        <div className={style.emptyState}>{t("activity.loading")}</div>
      ) : (
        <AltSheetView
          forms={forms}
          canManage={canManage}
          canViewAllRowsForForm={canViewAllRowsForForm}
          canDeleteAnyRow={canDeleteAnyRow}
          initialFormId={activeSheetFormId}
          initialRowId={urlRowId}
          initialEdit={urlEdit}
          onInitialEditConsumed={consumeSheetEditQuery}
          onFormSelect={handleOpenSheet}
          onFormDeselect={handleBackToSheetList}
          onCopySheetLink={handleCopySheetLink}
          onUnreadCleared={clearFormUnread}
          boardName={board.name}
          board={board}
          onReuseDocument={handleReuseDocument}
        />
      );
    } else {
      content = (
        <AltFormList
          board={board}
          forms={forms}
          isLoading={isLoading} loadFailed={loadFailed}
          myRole={myRole}
          canManage={canManage}
          canDeleteAnyRow={canDeleteAnyRow}
          canModifyForm={canModifyForm}
          onFormClick={handleFormClick}
          onRespondForm={handleOpenRenderer}
          onViewDrafts={handleOpenDrafts}
          onViewMyResponses={handleOpenMyResponses}
          onOpenSheet={handleOpenSheet}
          onCreateForm={() => handleOpenBuilder()}
          onRefresh={() => {
            loadForms();
            loadPendingApprovals();
          }}
          onCopyFormLink={handleCopyFormLink}
          onNotice={setLinkCopiedMessage}
          onTemplateApplied={(form, people) => {
            // 적용한 활동은 비공개다. 편집 화면으로 가고, 되살리지 못한 결재자·회람 대상이 있으면 한 줄로 알린다(#2786).
            loadForms();
            handleOpenBuilder(form._id);
            if (people?.missing) setLinkCopiedMessage(t("activity.templatePeopleMissing", { count: people.missing }));
          }}
          openApprovalRowId={urlApprovalRowId}
          onPendingApprovalCountChange={setPendingApprovalCount}
          onGradeTodoCountChange={setGradeTodoCount}
        />
      );
    }

    // 문서 탭과 동일한 상단 여백
    return <div style={{ paddingTop: 20 }}>{content}</div>;
  };

  // 키는 주소·비교용(boardTabs.ts), 이름은 사전에서. legacy는 예전 주소의 해시 이름.
  const tabItem = (key: TBoardTab, element: React.ReactNode): TabItem => ({
    key,
    label: t(`tab.${key}`),
    element,
    legacy: [BOARD_TAB_LEGACY_NAME[key]],
  });
  const tabItems: TabItem[] = [
    tabItem(BOARD_TAB.activities, renderActivityPanel()),
    tabItem(
      BOARD_TAB.docs,
      <div style={{ paddingTop: 20 }}>
        <AltDocsView board={board} onPostsChanged={loadDocsUnread} inCourse={!!surface} />
      </div>
    ),
  ];

  if (isChatEnabled) {
    tabItems.push(
      tabItem(
        BOARD_TAB.chat,
        <BoardChatFrame>
          <BoardChatContainer
            board={board}
            onNewMessage={() => {
              if (activeTabRef.current !== BOARD_TAB.chat) {
                setChatUnreadCount((prev) => prev + 1);
              }
            }}
          />
        </BoardChatFrame>
      )
    );
  }

  if (driveEnabled) tabItems.push(tabItem(BOARD_TAB.materials, <BoardDrive boardId={board._id} />));

  // 수업 평탄화: 단일 표면만 렌더
  if (surface) {
    if (surface === BOARD_TAB.chat && !isChatEnabled) {
      return (
        <div className={style.emptyState}>{t("view.chatDisabled")}</div>
      );
    }
    return (
      <>
        {tabItems.find((item) => item.key === surface)?.element ?? (
          <div className={style.emptyState}>{t("view.empty")}</div>
        )}
        {linkCopiedPopup}
      </>
    );
  }

  const tabBadges: Record<string, number> = {};
  if (activityBadgeCount > 0) tabBadges[BOARD_TAB.activities] = activityBadgeCount;
  if (docsUnreadCount > 0) tabBadges[BOARD_TAB.docs] = docsUnreadCount;
  if (isChatEnabled && chatUnreadCount > 0) tabBadges[BOARD_TAB.chat] = chatUnreadCount;

  return (
    <>
      <Tab
        items={tabItems}
        // 새 디자인: 머리 띠 왼쪽 선에 맞춘다 (Tab 기본값)
        align={isModernStyle ? undefined : "center"}
        dontUsePaths={embedded}
        defaultTab={BOARD_TAB.activities}
        badges={tabBadges}
        onTabChange={handleTabChange}
        onTabReselect={embedded ? undefined : handleTabReselect}
      />
      {linkCopiedPopup}
    </>
  );
};

export default AltBoardView;
