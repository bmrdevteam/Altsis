import { BOARD_TAB } from "utils/boardTabs";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatDateTimeWithWeekday } from "i18n/format";
import { instantLabel } from "./formDates";
import { useNavigate } from "react-router-dom";
import style from "./altBoard.module.scss";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAuth } from "contexts/authContext";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { isCurrentApprover, normalizeApprovalValue } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import { TActivityOutput, TApprovalLine } from "types/altForm";
import ApprovalAnswerView from "./ApprovalAnswerView";
import ApprovalProgressBlock from "./ApprovalProgressBlock";
import ApprovalReasonField, { confirmDecisionReason } from "./ApprovalReasonField";
import FilePreviewModal from "./FilePreviewModal";
import { TFormFileRef } from "./formFilePreview";
import { composeApprovalCardTitle } from "./sheetApprovalList";
import ActivityOutputView from "./output/ActivityOutputView";
import OutputBar from "./output/OutputBar";
import type { TOutputView } from "./output/OutputViewSwitch";
import outputStyle from "./output/output.module.scss";

type FieldMeta = {
  _id: string;
  label: string;
  type: string;
  content?: string;
  options?: string[];
  approvalLine?: TApprovalLine;
};

type PendingItem = {
  rowId: string;
  formId: string;
  formTitle: string;
  fieldId: string;
  fieldLabel: string;
  stepLabel?: string;
  respondentName?: string;
  respondentClass?: { grade?: string; group?: string };
  respondentId?: string;
  currentApproverName?: string;
  currentApproverId?: string;
  currentStep?: number;
  totalSteps?: number;
  submittedAt?: string;
  approval?: any;
  rowData?: Record<string, any>;
  fields?: FieldMeta[];
};

type ActiveKind = "approve" | "outgoing";

type Props = {
  boardId: string;
  canDeleteAnyRow?: boolean;
  onCountChange?: (count: number) => void;
  /** 첫 조회(또는 board 변경 후 조회) 완료 — 레이아웃 밀림 방지용 */
  onSettled?: () => void;
  /** 알림 딥링크 등으로 특정 행을 바로 열기 */
  openRowId?: string | null;
  onOpenHandled?: () => void;
  /** 할 일·승인 카드 키워드 필터 (제목·응답자) */
  keyword?: string;
  /** 결재 창만 띄운다. 보드에 들어갈 수 없는 결재자가 할 일이나 알림에서 열 때 쓴다 */
  onlyPopup?: boolean;
  /** onlyPopup의 창이 닫힘. 그 응답이 내 차례가 아니면 found는 false */
  onPopupClosed?: (found: boolean) => void;
  /** 상태 칩 선택 시 할 일 UI만 숨김 (데이터·뱃지 로드는 유지) */
  hidden?: boolean;
  /** 키워드 적용 후 결재/승인진행 건수 (할 일 칩용) */
  onVisibleTodoCounts?: (counts: {
    approve: number;
    outgoing: number;
  }) => void;
  /** 할 일 섹션: 채점 대기 카드들 (승인 다음·미제출 앞) */
  gradeCards?: ReactNode;
  gradeCount?: number;
  /** 할 일 섹션 하단: 미제출 카드들 */
  unsubmittedCards?: ReactNode;
  unsubmittedCount?: number;
};

const pendingItemCardTitle = (item: PendingItem) =>
  composeApprovalCardTitle(item.formTitle, item.rowData, item.fields);

const pendingMatchesKeyword = (item: PendingItem, keyword: string) => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return true;
  return (
    pendingItemCardTitle(item).toLowerCase().includes(kw) ||
    (item.respondentName || "").toLowerCase().includes(kw) ||
    (item.respondentId || "").toLowerCase().includes(kw) ||
    (item.stepLabel || "").toLowerCase().includes(kw) || shownStepLabel(item.stepLabel).toLowerCase().includes(kw) ||
    (item.fieldLabel || "").toLowerCase().includes(kw) ||
    (item.currentApproverName || "").toLowerCase().includes(kw) ||
    (item.currentApproverId || "").toLowerCase().includes(kw)
  );
};

const SUBMITTED_STAMP = { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" } as const;
const formatSubmittedAt = (iso?: string) => (iso ? formatDateTimeWithWeekday(iso) : null);

const PendingApprovalsPanel = ({
  boardId,
  canDeleteAnyRow = false,
  onCountChange,
  onSettled,
  openRowId,
  onOpenHandled,
  keyword = "",
  hidden = false,
  onlyPopup = false,
  onPopupClosed,
  onVisibleTodoCounts,
  gradeCards,
  gradeCount = 0,
  unsubmittedCards,
  unsubmittedCount = 0,
}: Props) => {
  const { t } = useTranslation("forms");
  const { AltSheetRowAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<PendingItem[]>([]);
  const [outgoing, setOutgoing] = useState<PendingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState<PendingItem | null>(null);
  const [outputs, setOutputs] = useState<Record<string, TActivityOutput>>({});
  const [outputView, setOutputView] = useState<TOutputView>("document");
  const paperRef = useRef<HTMLDivElement>(null);
  const [activeKind, setActiveKind] = useState<ActiveKind>("approve");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewFile, setPreviewFile] = useState<TFormFileRef | null>(null);
  const openedRef = useRef<string | null>(null);
  const settledOnceRef = useRef(false);
  const loadGenRef = useRef(0);

  const openItem = (item: PendingItem, kind: ActiveKind) => {
    setActive(item);
    setActiveKind(kind);
    setOutputView("document");
    setReason("");
    setPreviewFile(null);
  };

  const load = async (opts?: { announceSettled?: boolean }) => {
    const gen = ++loadGenRef.current;
    setLoading(true);
    try {
      const { items: list, outgoing: outList, outputs: documents, count } =
        await AltSheetRowAPI.RAltSheetRowPendingApprovals({
          query: { board: boardId },
        });
      if (gen !== loadGenRef.current) return;
      setItems(list);
      setOutgoing(outList);
      setOutputs(documents);
      onCountChange?.(count);
    } catch (err) {
      if (gen !== loadGenRef.current) return;
      ALERT_ERROR(err);
    } finally {
      if (gen !== loadGenRef.current) return;
      setLoading(false);
      if (opts?.announceSettled !== false && !settledOnceRef.current) {
        settledOnceRef.current = true;
        onSettled?.();
      }
    }
  };

  useEffect(() => {
    settledOnceRef.current = false;
    setItems([]);
    setOutgoing([]);
    setActive(null);
    load({ announceSettled: true });
  }, [boardId]);

  useEffect(() => {
    if (!openRowId) return;
    if (openedRef.current === openRowId) return;
    if (loading) return;
    const approveMatch = items.find(
      (i) => String(i.rowId) === String(openRowId)
    );
    if (approveMatch) {
      openedRef.current = openRowId;
      openItem(approveMatch, "approve");
      onOpenHandled?.();
      return;
    }
    const outgoingMatch = outgoing.find(
      (i) => String(i.rowId) === String(openRowId)
    );
    if (outgoingMatch) {
      openedRef.current = openRowId;
      openItem(outgoingMatch, "outgoing");
      onOpenHandled?.();
    }
  }, [openRowId, items, outgoing, loading, onOpenHandled]);

  const handleAction = async (status: "approved" | "rejected") => {
    if (!active || activeKind !== "approve") return;
    if (!confirmDecisionReason(status, reason)) return;
    setBusy(true);
    try {
      await AltSheetRowAPI.UAltSheetRow({
        params: { _id: active.rowId },
        data: {
          data: {
            [active.fieldId]: { status, reason },
          },
        },
      });
      setActive(null);
      setReason("");
      await load();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  // 결재 창만 띄운 때: 창이 닫히거나 열 것이 없으면 부른 쪽에 알린다
  const popupOpened = !!active;
  const popupWasOpen = useRef(false);
  useEffect(() => {
    if (!onlyPopup || loading) return;
    if (popupOpened) {
      popupWasOpen.current = true;
      return;
    }
    const waiting = !popupWasOpen.current && [...items, ...outgoing].some((item) => String(item.rowId) === String(openRowId));
    if (!waiting) onPopupClosed?.(popupWasOpen.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 창이 열리고 닫힐 때만 본다
  }, [onlyPopup, loading, popupOpened]);

  const visibleItems = useMemo(
    () => items.filter((item) => pendingMatchesKeyword(item, keyword)),
    [items, keyword]
  );
  const visibleOutgoing = useMemo(
    () => outgoing.filter((item) => pendingMatchesKeyword(item, keyword)),
    [outgoing, keyword]
  );

  useEffect(() => {
    onVisibleTodoCounts?.({
      approve: visibleItems.length,
      outgoing: visibleOutgoing.length,
    });
  }, [visibleItems.length, visibleOutgoing.length, onVisibleTodoCounts]);

  if (
    loading &&
    items.length === 0 &&
    outgoing.length === 0 &&
    gradeCount === 0 &&
    unsubmittedCount === 0
  ) {
    return null;
  }

  if (hidden) {
    return null;
  }

  const todoCount =
    visibleItems.length +
    visibleOutgoing.length +
    gradeCount +
    unsubmittedCount;
  const showTodoSection = todoCount > 0 && !onlyPopup;
  const isReadonly = activeKind === "outgoing";

  const visibleFields = (active?.fields || []).filter(
    (f) => f.type !== "approval"
  );

  const activeSubmittedAt = formatSubmittedAt(active?.submittedAt);

  const activeApprovalField = active
    ? active.fields?.find((f) => f._id === active.fieldId)
    : undefined;
  const activeApprovalData = active
    ? normalizeApprovalValue(
        active.approval ?? active.rowData?.[active.fieldId],
        activeApprovalField
      )
    : null;

  const isActiveCurrentApprover = isCurrentApprover(
    activeApprovalData,
    currentUser?.userId,
    activeApprovalField
  );
  const canEditActive =
    !!active && !onlyPopup && (canDeleteAnyRow || isActiveCurrentApprover);

  const handleEdit = () => {
    if (!active) return;
    const { rowId, formId } = active;
    setActive(null);
    navigate(`/boards/${boardId}?sheet=${formId}&row=${rowId}&edit=1#${BOARD_TAB.activities}`);
  };

  const activeOutput = active ? outputs[active.formId] : undefined;
  const asDocument = !!activeOutput && outputView === "document";
  /** 문서가 있는 활동은 문서 위의 줄에, 없으면 창 아래에 놓는다 */
  const actionButtons = (withClose: boolean) => (
    <>
              {canEditActive && (
                <Button type="ghost" disabled={busy} onClick={handleEdit}>
                  {t("approvalView.edit")}
                </Button>
              )}
              {withClose && (
              <Button
                type="ghost"
                disabled={busy}
                onClick={() => setActive(null)}
              >
                {t("approvalView.close")}
              </Button>
              )}
              {!isReadonly && (
                <>
                  <Button
                    type="ghost"
                    disabled={busy}
                    style={{ color: "var(--status-error-text)" }}
                    onClick={() => handleAction("rejected")}
                  >
                    {t("approvalView.reject")}
                  </Button>
                  <Button
                    type="ghost"
                    disabled={busy}
                    style={{ color: "var(--status-success-text)" }}
                    onClick={() => handleAction("approved")}
                  >
                    {t("approvalView.approve")}
                  </Button>
                </>
              )}
    </>
  );
  const reasonField = !isReadonly && (
    <div className={style.approvalReasonSection}>
      <ApprovalReasonField id="approval-reason" value={reason} onChange={setReason} disabled={busy} />
    </div>
  );

  return (
    <>
      {showTodoSection && (
        <section
          className={style.formSectionPanel}
          style={{ marginBottom: 16 }}
        >
          <div className={style.formSectionHeaderStatic}>
            <div className={style.formSectionHeaderMain}>
              <h3 className={style.formSectionTitle}>{t("approvalView.todo")}</h3>
              <span className={style.formSectionCount}>{todoCount}</span>
            </div>
          </div>
          <div className={style.formSectionBody}>
            <div className={style.formCardList}>
              {visibleItems.map((item) => (
                <div
                  key={`approve_${item.rowId}_${item.fieldId}`}
                  className={style.formCard}
                  title={t("approvalView.review")}
                  onClick={() => openItem(item, "approve")}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openItem(item, "approve");
                    }
                  }}
                >
                  <div className={style.formCardMain}>
                    <div
                      className={`${style.formCardLeadIcon} ${style.formCardLeadIconWarning}`}
                      aria-hidden
                    >
                      <Svg type="list_check" width="20px" height="20px" />
                    </div>
                    <div className={style.formCardLeft}>
                      <div className={style.formCardTitle}>
                        {pendingItemCardTitle(item)}
                      </div>
                      <div className={style.formCardMeta}>
                        <span
                          className={`${style.formCardBadge} ${style.badgeApproval}`}
                        >
                          {shownStepLabel(item.stepLabel) || item.fieldLabel}
                        </span>
                        {item.respondentName && (
                          <span>
                            {item.respondentName}
                            {item.respondentId ? `(${item.respondentId})` : ""}
                          </span>
                        )}
                        {item.submittedAt && (
                          <span>
                            {instantLabel(item.submittedAt, SUBMITTED_STAMP)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {visibleOutgoing.map((item) => {
                const stepNum =
                  typeof item.currentStep === "number"
                    ? item.currentStep + 1
                    : null;
                const total = item.totalSteps || 0;
                return (
                  <div
                    key={`outgoing_${item.rowId}_${item.fieldId}`}
                    className={style.formCard}
                    title={t("approvalView.progressCheck")}
                    onClick={() => openItem(item, "outgoing")}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openItem(item, "outgoing");
                      }
                    }}
                  >
                  <div className={style.formCardMain}>
                    <div
                      className={`${style.formCardLeadIcon} ${style.formCardLeadIconInfo}`}
                      aria-hidden
                    >
                      <Svg type="list_check" width="20px" height="20px" />
                    </div>
                    <div className={style.formCardLeft}>
                      <div className={style.formCardTitle}>
                        {pendingItemCardTitle(item)}
                      </div>
                      <div className={style.formCardMeta}>
                        <span
                          className={`${style.formCardBadge} ${style.badgeOptional}`}
                        >
                          {t("approvalView.progress")}
                          {stepNum != null && total > 0
                            ? ` ${stepNum}/${total}`
                            : ""}
                        </span>
                        {item.stepLabel && (
                          <span
                            className={`${style.formCardBadge} ${style.badgeApproval}`}
                          >
                            {t("approvalView.waitingStep", { step: shownStepLabel(item.stepLabel) })}
                          </span>
                        )}
                        {item.currentApproverName && (
                          <span>
                            {item.currentApproverName}
                            {item.currentApproverId
                              ? `(${item.currentApproverId})`
                              : ""}
                          </span>
                        )}
                        {item.submittedAt && (
                          <span>
                            {instantLabel(item.submittedAt, SUBMITTED_STAMP)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  </div>
                );
              })}
              {gradeCards}
              {unsubmittedCards}
            </div>
          </div>
        </section>
      )}

      {active && (
        <Popup
          title={`${pendingItemCardTitle(active)} · ${
            isReadonly
              ? t("approvalView.progress")
              : shownStepLabel(active.stepLabel) || t("approvalView.approve")
          }`}
          setState={(v: boolean) => {
            if (!v && !busy) setActive(null);
          }}
          closeBtn={!busy}
          contentScroll
          style={{
            maxWidth: "min(960px, 96vw)",
            width: "100%",
          }}
          footer={activeOutput ? undefined : (
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "8px",
                width: "100%",
              }}
            >
              {actionButtons(true)}
            </div>
          )}
        >
          <div className={style.approvalPopupBody}>
            <div className={style.rendererBody}>
              {activeOutput && (
                <>
                  <OutputBar view={outputView} onView={setOutputView} paperRef={paperRef} title={pendingItemCardTitle(active)}>
                    {actionButtons(false)}
                  </OutputBar>
                  {reasonField}
                </>
              )}
              {activeOutput && asDocument && (
                <div className={outputStyle.desk} ref={paperRef}>
                  <ActivityOutputView
                    output={activeOutput}
                    fields={active.fields || []}
                    data={{ ...active.rowData, [active.fieldId]: active.approval }}
                    submitter={active.respondentName}
                    submitterClass={active.respondentClass}
                    submittedAt={active.submittedAt}
                    onPreview={setPreviewFile}
                  />
                </div>
              )}
              {!asDocument && (
              <>
              <div className={style.rendererMeta}>
                <span
                  className={`${style.formCardBadge} ${
                    isReadonly ? style.badgeOptional : style.badgeApproval
                  }`}
                >
                  {isReadonly
                    ? t("approvalView.progress")
                    : shownStepLabel(active.stepLabel) || active.fieldLabel || t("approvalView.approve")}
                </span>
                {isReadonly && active.stepLabel && (
                  <span className={`${style.formCardBadge} ${style.badgeApproval}`}>
                    {t("approvalView.waitingStep", { step: shownStepLabel(active.stepLabel) })}
                  </span>
                )}
              </div>

              <div className={style.readonlyBanner}>
                <div className={style.readonlyBannerText}>
                  {isReadonly ? (
                    <>
                      <strong>{t("approvalView.mineProgress")}</strong>
                      {active.currentApproverName && (
                        <span>
                          {t("approvalView.currentApprover", { name: active.currentApproverName })}
                          {active.currentApproverId ? ` (${active.currentApproverId})` : ""}
                        </span>
                      )}
                      {activeSubmittedAt && (
                        <span>{t("approvalView.submittedAt", { time: activeSubmittedAt })}</span>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>
                        {active.respondentName || t("approvalView.submitter")}
                        {active.respondentId
                          ? ` (${active.respondentId})`
                          : ""}
                      </strong>
                      {activeSubmittedAt && (
                        <span>{t("approvalView.submittedAt", { time: activeSubmittedAt })}</span>
                      )}
                    </>
                  )}
                </div>
              </div>
              </>
              )}

              {!asDocument && visibleFields.map((f) => {
                const val = active.rowData?.[f._id];
                const empty =
                  f.type === "content"
                    ? !f.content && !val
                    : val == null ||
                      val === "" ||
                      (Array.isArray(val) && val.length === 0);
                if (empty && f.type === "content" && !f.content) return null;

                const showLabel =
                  f.type !== "content" || Boolean(f.label?.trim());

                return (
                  <div key={f._id} className={style.questionItem}>
                    {showLabel && (
                      <div className={style.questionLabel}>
                        <span className={style.questionLabelText}>
                          {f.label}
                        </span>
                      </div>
                    )}
                    <div className={style.docViewValue}>
                      <ApprovalAnswerView field={f} value={val} onPreview={setPreviewFile} />
                    </div>
                  </div>
                );
              })}

              <ApprovalProgressBlock
                approvalData={activeApprovalData}
                currentStepIndex={activeApprovalData?.currentStep ?? 0}
              />

              {!activeOutput && reasonField}
            </div>
          </div>
        </Popup>
      )}
      <FilePreviewModal
        file={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </>
  );
};

export default PendingApprovalsPanel;
