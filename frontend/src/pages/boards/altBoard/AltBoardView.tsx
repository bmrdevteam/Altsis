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
import { isSchoolManager } from "utils/schoolManager";
import { useAppPrefix } from "hooks/useAppPrefix";
import { useAppNavigate } from "hooks/useAppNavigate";
import { copyClipBoard } from "functions/functions";
import Tab from "components/tab/Tab";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import AltFormList from "./AltFormList";
import { useBoardTabFromUrl } from "./useBoardTabFromUrl";
import AltFormBuilder from "./AltFormBuilder";
import AltFormRenderer from "./AltFormRenderer";
import AltSheetView from "./AltSheetView";
import AltDocsView from "./AltDocsView";
import useRegisterAlterSnapshot from "hooks/useRegisterAlterSnapshot";
import BoardChatContainer from "./BoardChatContainer";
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
  isFormRespondent,
} from "./formAccess";
import { shouldShowUnsubmittedTodoForm } from "./weekdaySchedule";
import { alterBoardPlace } from "utils/alterBoardPlace";
import {
  getActivityBackNav,
  getActivityOpenNav,
  isActivityListUrl,
  removeHiddenActivityParams,
} from "./activityHistory";
import { TFormViewMode, urlModeToViewMode, viewModeToUrlMode } from "./reuseResponseDraft";

export type TAltBoardSurface = "활동" | "문서" | "채팅";

type Props = {
  board: TBoard;
  embedded?: boolean; // true when rendered inside another page (e.g. course tab)
  /** 수업 탭 평탄화: 지정 시 내부 Tab 없이 해당 표면만 렌더 */
  surface?: TAltBoardSurface;
};

const AltBoardView = ({ board, embedded, surface }: Props) => {
  const { currentUser, currentSchool, currentRegistration } = useAuth();
  const isModernStyle = useTheme().designStyle === "modern";
  const { AltFormAPI, BoardChatAPI, PostAPI, AltSheetRowAPI } = useAPIv2();
  const [searchParams, setSearchParams] = useSearchParams();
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
  const [pendingApprovalCount, setPendingApprovalCount] = useState(0);
  const [gradeTodoCount, setGradeTodoCount] = useState(0);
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

  const canManage =
    myRole === "admin" || myRole === "writer" || schoolMgr;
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
    if (
      form.creator != null &&
      String(form.creator) === String(currentUser._id)
    ) {
      return true;
    }
    return false;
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
  const urlRowId = embedded ? null : searchParams.get("row");
  const urlEdit = !embedded && searchParams.get("edit") === "1";
  const activeSheetFormId = embedded ? embeddedSheetFormId : urlSheetId;

  /** silent: Alter가 저장한 뒤처럼 목록을 비우지 않고 조용히 다시 읽을 때 */
  const loadForms = (silent = false) => {
    if (!silent) setIsLoading(true);
    AltFormAPI.RAltForms({ query: { board: board._id } })
      .then(({ forms: loaded }) => {
        const hiddenIds = new Set(
          loaded.filter(isBoardAppActivity).map((form) => form._id)
        );
        setForms(withoutBoardAppActivities(loaded));
        setIsLoading(false);
        if (embedded || hiddenIds.size === 0) return;
        updateLiveSearchParams((params) =>
          removeHiddenActivityParams(params, hiddenIds)
        );
      })
      .catch(() => {
        setForms([]);
        setIsLoading(false);
      });
  };

  const loadDocsUnread = useCallback(() => {
    PostAPI.RPostUnreadCount({ query: { board: board._id } })
      .then(({ count }) => setDocsUnreadCount(count))
      .catch(() => setDocsUnreadCount(0));
  }, [board._id]);

  const loadPendingApprovals = useCallback(() => {
    AltSheetRowAPI.RAltSheetRowPendingApprovals({
      query: { board: board._id },
    })
      .then(({ count }) => setPendingApprovalCount(count))
      .catch(() => setPendingApprovalCount(0));
  }, [board._id]);

  // Alter가 확인 카드로 활동을 만들거나 고치고, 결재를 처리하면 활동 목록과 결재 수를 다시 읽는다.
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    loadForms(true);
    loadPendingApprovals();
    loadDocsUnread();
  };
  useEffect(() => onAlterRefresh("boards", () => alterRefreshRef.current()), []);

  // surface 모드: 해당 탭에 필요한 데이터만 1회 로드 (중복 RAltForms 방지)
  useEffect(() => {
    if (surface) {
      activeTabRef.current = surface;
      if (surface === "활동") {
        loadForms();
        loadPendingApprovals();
      } else if (surface === "문서") {
        loadDocsUnread();
      } else if (surface === "채팅") {
        chatReadEpochRef.current += 1;
        setChatUnreadCount(0);
        markAllBoardChatRoomsRead({
          listRooms: () =>
            BoardChatAPI.RBoardChatRooms({
              params: { boardId: board._id },
            }),
          markRoomRead: (roomId) =>
            BoardChatAPI.UBoardChatRead({
              params: { boardId: board._id, roomId },
            }),
        }).catch(() => {});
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
      if (!isFormRespondent(f, currentUser, myRole, schoolRole, board.school || board.schoolId)) return false;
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
        if (activeTabRef.current === "채팅") {
          setChatUnreadCount(0);
          return;
        }
        const total = rooms.reduce(
          (sum, room) => sum + (room.unreadCount || 0),
          0
        );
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

    socket.on("new_message", (data: { boardId?: string }) => {
      if (data.boardId === board._id && activeTabRef.current !== "채팅") {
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
    if (tabKey === "채팅") {
      chatReadEpochRef.current += 1;
      setChatUnreadCount(0);
      markAllBoardChatRoomsRead({
        listRooms: () =>
          BoardChatAPI.RBoardChatRooms({
            params: { boardId: board._id },
          }),
        markRoomRead: (roomId) =>
          BoardChatAPI.UBoardChatRead({
            params: { boardId: board._id, roomId },
          }),
      }).catch(() => {});
    }
    if (tabKey === "문서") {
      loadDocsUnread();
    }
    if (tabKey === "활동") {
      loadForms();
      loadPendingApprovals();
    }
  }, [board._id, loadDocsUnread, loadPendingApprovals]);
  const urlTabs = isChatEnabled ? ["활동", "문서", "채팅"] : ["활동", "문서"];
  useBoardTabFromUrl({ enabled: !embedded && !surface, tabs: urlTabs, activeTabRef, onTabChange: handleTabChange });

  // 예전 앱 주소(?app=)는 활동 목록으로 되돌린다. 기록은 지우지 않는다.
  useEffect(() => {
    if (embedded || !searchParams.has("app")) return;
    setSearchParams(
      (prev) => {
        if (!prev.has("app")) return prev;
        prev.delete("app");
        return prev;
      },
      { replace: true }
    );
  }, [embedded, searchParams, setSearchParams]);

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
      setSearchParams(
        (prev) => {
          prev.delete("form");
          prev.delete("mode");
          prev.delete("row");
          return prev;
        },
        { replace: true }
      );
    }
  }, [isLoading, urlFormId, urlMode, forms, canManage, builderFormId]);

  // 뒤로 단추 등으로 주소에서 ?form= 이 빠지면 열려 있던 양식 화면을 닫는다.
  useEffect(() => {
    if (embedded || urlFormId) return;
    setBuilderFormId((prev) => (prev == null ? prev : null));
    setRendererFormId((prev) => (prev == null ? prev : null));
  }, [embedded, urlFormId]);

  // 구 해시 #양식·#기록 → #활동 호환 (?sheet= 등 search 유지)
  useEffect(() => {
    if (embedded) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (hash === "양식" || hash === "기록") {
      navigate(`/boards/${board._id}${location.search}#활동`, {
        replace: true,
      });
    }
  }, [location.hash, location.search, embedded, board._id, navigate]);

  // form/sheet/approval 딥링크는 활동 탭에서만 유효 — 해시가 비면 #활동으로 맞춤
  useEffect(() => {
    if (embedded) return;
    const hasActivityDeepLink =
      searchParams.has("form") ||
      searchParams.has("sheet") ||
      searchParams.has("approval") ||
      searchParams.has("row") ||
      searchParams.has("edit");
    if (!hasActivityDeepLink) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (hash) return;
    navigate(`${location.pathname}${location.search}#활동`, { replace: true });
  }, [
    embedded,
    searchParams,
    location.hash,
    location.pathname,
    location.search,
    navigate,
  ]);

  // 탭 전환 시 활동 전용 파라미터·로컬 상태 정리 (standalone only)
  // 시트/양식은 #활동에서만 유지 — #기록 리다이렉트 이후에 동작
  useEffect(() => {
    if (embedded) return;
    const hash = decodeURIComponent(location.hash.replace("#", ""));
    if (hash === "기록") return; // 호환 redirect 대기
    if (!hash || hash === "활동") return;
    const hasActivityParams =
      searchParams.has("sheet") ||
      searchParams.has("form") ||
      searchParams.has("mode") ||
      searchParams.has("approval") ||
      searchParams.has("row") ||
      searchParams.has("edit");
    if (hasActivityParams) {
      setSearchParams(
        (prev) => {
          prev.delete("sheet");
          prev.delete("form");
          prev.delete("mode");
          prev.delete("approval");
          prev.delete("row");
          prev.delete("edit");
          return prev;
        },
        { replace: true }
      );
    }
    setBuilderFormId((prev) => (prev == null ? prev : null));
    setRendererFormId((prev) => (prev == null ? prev : null));
    setEmbeddedSheetFormId((prev) => (prev == null ? prev : null));
  }, [location.hash, embedded, searchParams, setSearchParams]);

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
    navigate(`/boards/${board._id}#활동`, { replace: true });
  };

  // Form builder 열기
  const handleOpenBuilder = (formId?: string) => {
    const id = formId || "new";
    setReuseSeed(null);
    setBuilderFormId(id);
    setRendererFormId(null);
    setEmbeddedSheetFormId(null);
    navigateActivity(`/boards/${board._id}?form=${id}&mode=edit#활동`);
  };

  // Form renderer 열기 (작성)
  const handleOpenRenderer = (formId: string) => {
    setReuseSeed(null);
    setRendererFormId(formId);
    setBuilderFormId(null);
    setEmbeddedSheetFormId(null);
    setEmbeddedRendererMode("compose");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=respond#활동`);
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
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=respond#활동`);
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
    setReuseSeed(null);
    setRendererFormId(formId);
    setBuilderFormId(null);
    setEmbeddedSheetFormId(null);
    setEmbeddedRendererMode("review");
    navigateActivity(`/boards/${board._id}?form=${formId}&mode=responses#활동`);
  };

  const handleRendererViewModeChange = (mode: TFormViewMode) => {
    setEmbeddedRendererMode(mode);
    if (embedded || !rendererFormId) return;
    navigateActivity(
      `/boards/${board._id}?form=${rendererFormId}&mode=${viewModeToUrlMode(
        mode
      )}#활동`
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
    navigateActivity(`/boards/${board._id}?sheet=${formId}#활동`);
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
          ? "양식 링크가 복사되었습니다."
          : "링크 복사에 실패했습니다."
      );
    });
  };

  const handleCopySheetLink = (formId: string) => {
    const url = `${window.location.origin}${prefix}/boards/${board._id}?sheet=${formId}#활동`;
    copyClipBoard(url).then((result) => {
      setLinkCopiedMessage(
        typeof result === "string"
          ? "기록 링크가 복사되었습니다."
          : "링크 복사에 실패했습니다."
      );
    });
  };

  const linkCopiedPopup = linkCopiedMessage ? (
    <Popup
      title="알림"
      setState={(v: boolean) => {
        if (!v) setLinkCopiedMessage(null);
      }}
      closeBtn
      style={{ maxWidth: "360px", width: "100%" }}
      footer={
        <Button type="ghost" onClick={() => setLinkCopiedMessage(null)}>
          확인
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
    visibleTab === "문서" ||
    (!embedded && !visibleTab && decodeURIComponent(location.hash.replace("#", "")) === "문서");

  // 보드 목록 화면: Alter 에이전트가 "이 보드"를 지금 연 보드로 고르게 알린다.
  // 활동 작성·응답·기록·채팅·문서 탭은 그 화면이 자기 문맥(보드 id 포함)을 따로 알린다.
  // 수업 화면에 끼운 탭(surface)은 그 탭이 보이는 탭이다. 문서·채팅 탭에서 보드 문맥이
  // 문서함·채팅 문맥을 덮어 「보드」로 보였다(#708). 활동 탭은 「수업명 · 활동」으로 보인다.
  const shownTab = surface || visibleTab;
  useRegisterAlterSnapshot({
    enabled:
      !!board._id &&
      shownTab !== "채팅" &&
      shownTab !== "문서" &&
      !docsShown &&
      !builderFormId &&
      !rendererFormId &&
      !activeSheetFormId,
    pageType: "board",
    label:
      surface === "활동"
        ? `${board.name ? `${board.name} · ` : ""}활동`
        : board.name
          ? `보드 · ${board.name}`
          : "보드",
    boardId: board._id,
    boardName: board.name,
    getChatSnapshot: () => ({
      summary: `${alterBoardPlace(board.name, !!surface).place} 활동 ${forms.length}개${surface ? `. ${alterBoardPlace(board.name, true).note}` : ""}`,
      items: forms.slice(0, 20).map((form) => ({
        title: form.title || "활동",
        fields: { 상태: form.isDraft ? "비공개" : "공개" },
      })),
      isPartial: forms.length > 20,
      totalCount: forms.length,
    }),
  });

  const rendererMode = embedded
    ? embeddedRendererMode
    : urlModeToViewMode(urlMode);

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
              navigateActivity(`/boards/${board._id}?form=${id}&mode=edit#활동`);
            }
          }}
        />
      );
    } else if (rendererFormId) {
      content = (
        <AltFormRenderer
          // 같은 양식에서 작성/내 응답만 바꿀 때는 초안(재사용·수정)을 유지
          key={rendererFormId}
          board={board}
          formId={rendererFormId}
          onBack={handleBackToList}
          initialViewMode={rendererMode}
          initialReviewRowId={urlRowId}
          onViewModeChange={handleRendererViewModeChange}
          initialReuseData={
            reuseSeed?.formId === rendererFormId ? reuseSeed.data : null
          }
          initialReuseNotice={
            reuseSeed?.formId === rendererFormId ? reuseSeed.notice : null
          }
        />
      );
    } else if (activeSheetFormId) {
      content = !myRole ? (
        <div className={style.emptyState}>
          이 보드의 기록에 접근할 권한이 없습니다.
        </div>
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
          isLoading={isLoading}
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
          openApprovalRowId={urlApprovalRowId}
          onPendingApprovalCountChange={setPendingApprovalCount}
          onGradeTodoCountChange={setGradeTodoCount}
        />
      );
    }

    // 문서 탭과 동일한 상단 여백
    return <div style={{ paddingTop: 20 }}>{content}</div>;
  };

  const tabItems: Record<string, React.ReactNode> = {
    활동: renderActivityPanel(),
    문서: (
      <div style={{ paddingTop: 20 }}>
        <AltDocsView board={board} onPostsChanged={loadDocsUnread} inCourse={!!surface} />
      </div>
    ),
  };

  if (isChatEnabled) {
    tabItems["채팅"] = (
      <div
        style={{
          paddingTop: 20,
          height: "calc(100dvh - 200px)",
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <BoardChatContainer
          board={board}
          onNewMessage={() => {
            if (activeTabRef.current !== "채팅") {
              setChatUnreadCount((prev) => prev + 1);
            }
          }}
        />
      </div>
    );
  }

  // 수업 평탄화: 단일 표면만 렌더
  if (surface) {
    if (surface === "채팅" && !isChatEnabled) {
      return (
        <div className={style.emptyState}>채팅이 비활성화되어 있습니다.</div>
      );
    }
    return (
      <>
        {tabItems[surface] ?? (
          <div className={style.emptyState}>표시할 내용이 없습니다.</div>
        )}
        {linkCopiedPopup}
      </>
    );
  }

  const tabBadges: Record<string, number> = {};
  if (activityBadgeCount > 0) tabBadges["활동"] = activityBadgeCount;
  if (docsUnreadCount > 0) tabBadges["문서"] = docsUnreadCount;
  if (isChatEnabled && chatUnreadCount > 0) tabBadges["채팅"] = chatUnreadCount;

  return (
    <>
      <Tab
        items={tabItems}
        // 새 디자인: 머리 띠 왼쪽 선에 맞춘다 (Tab 기본값)
        align={isModernStyle ? undefined : "center"}
        dontUsePaths={embedded}
        defaultTab="활동"
        badges={tabBadges}
        onTabChange={handleTabChange}
      />
      {linkCopiedPopup}
    </>
  );
};

export default AltBoardView;
