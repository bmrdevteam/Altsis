import { Ref, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import i18n from "i18n";
import { messageFromBody } from "hooks/_message";
import { shownStepLabel } from "utils/approvalStepLabel";
import { formatDateTimeWithWeekday } from "i18n/format";
import { FormImageAnswerView } from "./FormImageAnswer";
import { FormLocationAnswerView } from "./FormLocationAnswer";
import style from "./altBoard.module.scss";
import bStyle from "../boards.module.scss";
import { TAltForm, TAltFormField } from "types/altForm";
import { TAltSheetRow, TApprovalListStats } from "types/altSheet";
import { DateRange } from "components/dateRangeFilter/DateRangeFilterDropdown";
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Svg from "assets/svg/Svg";
import { DocumentView, MarkdownWysiwygView } from "components/markdown";
import { NO_PRINT_CLASS } from "utils/printArea";
import { formatAiChatCell } from "./formAiChat";
import { formatReadableValue } from "./formFieldDisplay";
import FilePreviewModal from "./FilePreviewModal";
import FormFileAnswerList from "./FormFileAnswerList";
import { TFormFileRef } from "./formFilePreview";
import SheetApprovalDocSection from "./SheetApprovalDocSection";
import {
  useApprovalFullRow,
  useApprovalListData,
} from "./useApprovalListData";
import {
  approvalItemKey,
  buildApprovalListItem,
  formatWaitingLabel,
  isSelectableApprovalItem,
  nextMyTurnItem,
  resolveApprovalPrintRows,
  shouldDefaultInboxToAll,
  TApprovalInboxFilter,
  TApprovalListItem,
  TApprovalListSort,
} from "./sheetApprovalList";

type Props = {
  form: TAltForm;
  fields: TAltFormField[];
  /** 상단 검색·항목 필터 (서버에서 적용) */
  keyword: string;
  textFilters: Record<string, string>;
  dateFilters: Record<string, DateRange>;
  /** 바뀌면 목록을 처음부터 다시 받는다 */
  reloadKey?: number;
  /** 머리말 "N명 제출 · M개 응답" 숫자. 받는 중이면 null */
  onStatsChange?: (stats: TApprovalListStats | null) => void;
  currentUserId?: string;
  currentUserOid?: string;
  printRootRef?: Ref<HTMLDivElement>;
  printTitle?: string;
  openRowId?: string | null;
  onOpenHandled?: () => void;
  onDecide: (
    rowId: string,
    fieldId: string,
    status: "approved" | "rejected" | "cancelled",
    reason: string
  ) => Promise<boolean>;
  onBulkDecide: (
    items: { rowId: string; fieldId: string }[],
    status: "approved" | "rejected",
    reason: string
  ) => Promise<{
    succeeded: { rowId: string; row: TAltSheetRow }[];
    failed: { rowId: string; message: string; code?: string; params?: Record<string, unknown> }[];
  }>;
  /** 일괄 인쇄 대상으로 체크한 문서 id (본문은 인쇄 때 따로 받는다) */
  onPrintSelectionChange?: (rowIds: string[]) => void;
  canEditRow?: (row: TAltSheetRow) => boolean;
  onEditRow?: (row: TAltSheetRow) => void;
  /** 이 결재 문서 내용으로 새 응답을 시작할 수 있는지 */
  canReuseDocument?: boolean;
  onReuseDocument?: (row: TAltSheetRow) => void;
};

const INBOX_CHIPS: {
  key: Exclude<TApprovalInboxFilter, "all">;
  icon: string;
  tone: string;
}[] = [
  { key: "mine", icon: "list_check", tone: "Approval" },
  { key: "pending", icon: "time", tone: "Pending" },
  { key: "approved", icon: "user_check", tone: "Submitted" },
  { key: "rejected", icon: "error", tone: "Closed" },
  { key: "mineSubmitted", icon: "profile", tone: "Optional" },
];

const CHIP_TONE_CLASS: Record<string, string> = {
  All: bStyle.filterChipToneAll,
  Approval: bStyle.filterChipToneApproval,
  Pending: bStyle.filterChipTonePending,
  Submitted: bStyle.filterChipToneSubmitted,
  Closed: bStyle.filterChipToneClosed,
  Optional: bStyle.filterChipToneOptional,
};

const SORT_OPTIONS: TApprovalListSort[] = ["submittedDesc", "waitingDesc", "stepAsc"];

const formatSubmittedAt = (iso?: string) => (iso ? formatDateTimeWithWeekday(iso) : "—");

const statusLabel = (status: TApprovalListItem["status"]) =>
  status === "approved" || status === "rejected" || status === "pending"
    ? i18n.t(`forms:approvalView.status.${status}`)
    : "—";

const statusBadgeClass = (status: TApprovalListItem["status"]) => {
  if (status === "approved") return style.badgeApproved;
  if (status === "rejected") return style.badgeRejected;
  return style.badgePending;
};

const SheetApprovalView = ({
  form,
  fields,
  keyword,
  textFilters,
  dateFilters,
  reloadKey = 0,
  onStatsChange,
  currentUserId,
  currentUserOid,
  printRootRef,
  printTitle,
  openRowId,
  onOpenHandled,
  onDecide,
  onBulkDecide,
  onPrintSelectionChange,
  canEditRow,
  onEditRow,
  canReuseDocument = false,
  onReuseDocument,
}: Props) => {
  const { t } = useTranslation("forms");
  const [inboxFilter, setInboxFilter] =
    useState<TApprovalInboxFilter>("mine");
  const [listSort, setListSort] =
    useState<TApprovalListSort>("submittedDesc");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [bulkReason, setBulkReason] = useState("");
  const [activeRowId, setActiveRowId] = useState<string | null>(null);
  const [popupReason, setPopupReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [previewFile, setPreviewFile] = useState<TFormFileRef | null>(null);
  const [fullRowNonce, setFullRowNonce] = useState(0);
  const didAutoInbox = useRef(false);

  const list = useApprovalListData({
    formId: form._id,
    inbox: inboxFilter,
    sort: listSort,
    keyword,
    textFilters,
    dateFilters,
    reloadKey,
  });
  const { counts, stats } = list;

  // 처음 받기 전에만 null. 칩을 바꿔 다시 받는 동안은 앞 숫자를 유지한다.
  useEffect(() => {
    onStatsChange?.(stats);
  }, [stats, onStatsChange]);

  // 서버가 정렬·필터한 순서 그대로
  const visibleItems = useMemo(
    () =>
      list.rows
        .map((row) =>
          buildApprovalListItem(row, fields, currentUserId, currentUserOid)
        )
        .filter((item): item is TApprovalListItem => !!item),
    [list.rows, fields, currentUserId, currentUserOid]
  );
  const hiddenItemCount = Math.max(0, list.total - visibleItems.length);

  useEffect(() => {
    if (didAutoInbox.current || list.loading) return;
    didAutoInbox.current = true;
    if (shouldDefaultInboxToAll(counts)) {
      setInboxFilter("all");
    }
  }, [list.loading, counts]);

  useEffect(() => {
    setSelectedKeys(new Set());
  }, [inboxFilter, listSort, keyword, textFilters, dateFilters]);

  useEffect(() => {
    if (!openRowId) return;
    setActiveRowId(String(openRowId));
    setPopupReason("");
    onOpenHandled?.();
  }, [openRowId, onOpenHandled]);

  const selectedItems = visibleItems.filter((item) =>
    selectedKeys.has(approvalItemKey(item))
  );
  const selectedApprovableItems = selectedItems.filter(
    isSelectableApprovalItem
  );

  useEffect(() => {
    const { rows, fromSelection } = resolveApprovalPrintRows(
      visibleItems,
      selectedKeys
    );
    onPrintSelectionChange?.(
      fromSelection ? rows.map((row) => String(row._id)) : []
    );
  }, [visibleItems, selectedKeys, onPrintSelectionChange]);

  const allVisibleChecked =
    visibleItems.length > 0 &&
    visibleItems.every((item) => selectedKeys.has(approvalItemKey(item)));

  // 팝업은 본문까지 받은 행으로 그린다. 받는 동안은 목록 줄로 머리만 보여 준다.
  const fullRow = useApprovalFullRow(form._id, activeRowId, fullRowNonce);
  const activeItem = useMemo(
    () =>
      fullRow.row && String(fullRow.row._id) === activeRowId
        ? buildApprovalListItem(
            fullRow.row,
            fields,
            currentUserId,
            currentUserOid
          )
        : null,
    [fullRow.row, activeRowId, fields, currentUserId, currentUserOid]
  );
  useEffect(() => {
    if (fullRow.missing) setActiveRowId(null);
  }, [fullRow.missing]);
  const activeListItem =
    visibleItems.find((item) => item.rowId === activeRowId) || null;
  const popupItem = activeItem || activeListItem;
  const activeIndex = activeRowId
    ? visibleItems.findIndex((item) => item.rowId === activeRowId)
    : -1;

  const openItem = (item: TApprovalListItem) => {
    setActiveRowId(item.rowId);
    setPopupReason("");
    setPreviewFile(null);
  };

  const toggleSelect = (item: TApprovalListItem) => {
    const key = approvalItemKey(item);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleChecked) {
      setSelectedKeys(new Set());
      return;
    }
    setSelectedKeys(new Set(visibleItems.map(approvalItemKey)));
  };

  const handleCancelApproval = async () => {
    if (busy || !activeItem) return;
    setBusy(true);
    try {
      const ok = await onDecide(
        activeItem.rowId,
        activeItem.fieldId,
        "cancelled",
        ""
      );
      if (ok) {
        setFullRowNonce((n) => n + 1);
        await list.refresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSingleDecide = async (status: "approved" | "rejected") => {
    if (busy || !activeItem || !activeItem.isMyTurn) return;
    if (status === "rejected" && !popupReason.trim()) {
      window.alert(t("approvalView.reasonRequired"));
      return;
    }
    setBusy(true);
    try {
      const ok = await onDecide(
        activeItem.rowId,
        activeItem.fieldId,
        status,
        popupReason.trim()
      );
      if (!ok) return;
      const next = nextMyTurnItem(visibleItems, activeItem.rowId);
      if (next) openItem(next);
      else setActiveRowId(null);
      await list.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleBulk = async (status: "approved" | "rejected") => {
    if (busy || selectedApprovableItems.length === 0) return;
    if (status === "rejected" && !bulkReason.trim()) {
      window.alert(t("approvalView.reasonRequired"));
      return;
    }
    if (
      !window.confirm(
        t(`approvalView.bulkConfirm.${status}${selectedApprovableItems.length === 1 ? "One" : "Many"}`, { n: selectedApprovableItems.length })
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      const { succeeded, failed } = await onBulkDecide(
        selectedApprovableItems.map((item) => ({
          rowId: item.rowId,
          fieldId: item.fieldId,
        })),
        status,
        bulkReason.trim()
      );
      if (succeeded.length === 0 && failed.length === 0) return;
      setSelectedKeys(new Set());
      setBulkReason("");
      await list.refresh();
      if (failed.length === 0) {
        window.alert(t(`approvalView.bulkDone.${status}${succeeded.length === 1 ? "One" : "Many"}`, { n: succeeded.length }));
        return;
      }
      window.alert(
        t("approvalView.bulkPartial", { ok: succeeded.length, fail: failed.length }) +
          (failed[0]?.message ? `\n${messageFromBody(failed[0])}` : "")
      );
    } finally {
      setBusy(false);
    }
  };

  const renderFieldValue = (field: TAltFormField) => {
    if (!activeItem) return null;
    const val = activeItem.row.data?.[field._id];

    if (field.type === "file") {
      const fileItems = Array.isArray(val) ? val : [];
      return (
        <FormFileAnswerList items={fileItems} onPreview={setPreviewFile} />
      );
    }
    if (field.type === "link" && val && typeof val === "object" && val.url) {
      const href = String(val.url).startsWith("http")
        ? val.url
        : `https://${val.url}`;
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={style.uploadedFileLink}
        >
          {val.title || val.ogTitle || val.url}
        </a>
      );
    }
    if (field.type === "docResponse" && val) {
      return (
        <div className={style.contentFieldBody}>
          <MarkdownWysiwygView content={formatReadableValue(val)} />
        </div>
      );
    }
    if (field.type === "aiChat") {
      return formatAiChatCell(val) || (
        <span style={{ color: "var(--text-color-2)", fontStyle: "italic" }}>
          —
        </span>
      );
    }
    if (field.type === "signature" || field.type === "drawing") {
      return <FormImageAnswerView mode={field.type} value={val} />;
    }

    if (field.type === "location") {
      return <FormLocationAnswerView value={val} />;
    }

    if (field.type === "content") {
      const md = field.content || val;
      if (!md) {
        return (
          <span style={{ color: "var(--text-color-2)", fontStyle: "italic" }}>
            —
          </span>
        );
      }
      return (
        <div className={style.contentFieldBody}>
          <DocumentView content={String(md)} />
        </div>
      );
    }
    const display = formatReadableValue(val);
    if (!display) {
      return (
        <span style={{ color: "var(--text-color-2)", fontStyle: "italic" }}>
          —
        </span>
      );
    }
    if (field.type === "textarea") {
      return (
        <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
          {display}
        </div>
      );
    }
    return <>{display}</>;
  };

  const emptyMessage = t(`approvalView.empty.${inboxFilter}`);
  const isReadonlyPopup = !!popupItem && !popupItem.isMyTurn;

  return (
    <>
      <div ref={printRootRef} className={style.sheetApprovalView}>
        {printTitle ? (
          <div className={style.printTitle}>{printTitle}</div>
        ) : null}

        <div
          className={`${style.sheetApprovalToolbar} ${style.noPrint} ${NO_PRINT_CLASS}`}
        >
          <div
            className={bStyle.filterChipRow}
            role="radiogroup"
            aria-label={t("approvalView.statusAria")}
          >
            <button
              type="button"
              className={`${bStyle.filterChip} ${CHIP_TONE_CLASS.All} ${
                inboxFilter === "all" ? bStyle.filterChipActive : ""
              }`}
              aria-pressed={inboxFilter === "all"}
              onClick={() => setInboxFilter("all")}
            >
              <span className={bStyle.filterChipIcon} aria-hidden>
                <Svg type="list" width="12px" height="12px" />
              </span>
              {t("approvalView.chip.all", { n: counts.all })}
            </button>
            {INBOX_CHIPS.map((chip) => {
              const count = counts[chip.key];
              if (chip.key !== "mine" && count <= 0) return null;
              return (
                <button
                  key={chip.key}
                  type="button"
                  className={`${bStyle.filterChip} ${CHIP_TONE_CLASS[chip.tone]} ${
                    inboxFilter === chip.key ? bStyle.filterChipActive : ""
                  }`}
                  aria-pressed={inboxFilter === chip.key}
                  onClick={() => setInboxFilter(chip.key)}
                >
                  <span className={bStyle.filterChipIcon} aria-hidden>
                    <Svg type={chip.icon} width="12px" height="12px" />
                  </span>
                  {t(`approvalView.chip.${chip.key}`)} {count}
                </button>
              );
            })}
          </div>
          <label className={style.sheetSortLabel} htmlFor="approval-list-sort">
            {t("approvalView.sort.label")}
            <select
              id="approval-list-sort"
              className={style.sheetSortSelect}
              value={listSort}
              onChange={(e) =>
                setListSort(e.target.value as TApprovalListSort)
              }
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {t(`approvalView.sort.${opt}`)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {selectedItems.length > 0 && (
          <div
            className={`${style.sheetApprovalBulkBar} ${style.noPrint} ${NO_PRINT_CLASS}`}
            role="region"
            aria-label={t("approvalView.bulkAria")}
          >
            <span className={style.sheetApprovalBulkCount}>
              {t("approvalView.selected", { n: selectedItems.length })}
              {selectedApprovableItems.length > 0 &&
              selectedApprovableItems.length !== selectedItems.length
                ? t("approvalView.approvable", { n: selectedApprovableItems.length })
                : ""}
            </span>
            {selectedApprovableItems.length > 0 && (
              <>
                <input
                  className={style.approvalReasonInput}
                  placeholder={t("approvalView.bulkReason")}
                  value={bulkReason}
                  onChange={(e) => setBulkReason(e.target.value)}
                  disabled={busy}
                  aria-label={t("approvalView.bulkReasonAria")}
                />
                <div className={style.sheetApprovalBulkActions}>
                  <Button
                    type="ghost"
                    className={`${style.sheetApprovalBulkButton} ${style.sheetApprovalBulkRejectButton}`}
                    disabled={busy}
                    onClick={() => handleBulk("rejected")}
                  >
                    {t("approvalView.bulkReject")}
                  </Button>
                  <Button
                    className={style.sheetApprovalBulkButton}
                    disabled={busy}
                    onClick={() => handleBulk("approved")}
                  >
                    {t("approvalView.bulkApprove")}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}

        {list.loading && visibleItems.length === 0 ? (
          <div className={style.sheetEmpty} role="status">
            {t("approvalView.loading")}
          </div>
        ) : stats?.totalRowCount === 0 ? (
          <div className={style.sheetEmpty}>{t("approvalView.noResponses")}</div>
        ) : visibleItems.length === 0 ? (
          <div className={style.sheetEmpty}>
            <p className={style.sheetApprovalEmptyCopy}>{emptyMessage}</p>
            {inboxFilter === "mine" && counts.all > 0 && (
              <Button type="ghost" onClick={() => setInboxFilter("all")}>
                {t("approvalView.showAll")}
              </Button>
            )}
          </div>
        ) : (
          <div className={style.sheetTableWrap}>
            <table
              className={`${style.sheetTable} ${style.sheetApprovalTable}`}
              aria-label={t("approvalView.listAria")}
            >
              <thead>
                <tr>
                  <th className={`${style.sheetApprovalCheckCol} ${style.noPrint} ${NO_PRINT_CLASS}`}>
                    <input
                      type="checkbox"
                      checked={allVisibleChecked}
                      disabled={visibleItems.length === 0}
                      onChange={toggleSelectAll}
                      aria-label={t("approvalView.selectAllAria")}
                    />
                  </th>
                  <th>{t("approvalView.col.status")}</th>
                  <th>{t("approvalView.col.title")}</th>
                  <th>{t("approvalView.col.drafter")}</th>
                  <th>{t("approvalView.col.step")}</th>
                  <th>{t("approvalView.col.waiting")}</th>
                  <th>{t("approvalView.col.submittedAt")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((item) => {
                  const key = approvalItemKey(item);
                  const checked = selectedKeys.has(key);
                  return (
                    <tr
                      key={key}
                      className={`${style.sheetApprovalRow} ${
                        item.isMyTurn ? style.sheetApprovalRowMine : ""
                      }`}
                      title={t("approvalView.open")}
                      onClick={() => openItem(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openItem(item);
                        }
                      }}
                      tabIndex={0}
                    >
                      <td
                        className={`${style.sheetApprovalCheckCol} ${style.noPrint} ${NO_PRINT_CLASS}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busy}
                          onChange={() => toggleSelect(item)}
                          aria-label={t("approvalView.selectAria", { title: item.title })}
                        />
                      </td>
                      <td>
                        <span
                          className={`${style.approvalBadge} ${statusBadgeClass(
                            item.status
                          )}`}
                        >
                          {statusLabel(item.status)}
                        </span>
                      </td>
                      <td className={style.sheetApprovalTitleCell}>
                        <div className={style.sheetApprovalTitleInner}>
                          <span className={style.sheetApprovalTitleText}>
                            {item.title}
                          </span>
                          {item.attachmentCount > 0 ? (
                            <span
                              className={style.sheetApprovalAttachMark}
                              title={t(item.attachmentCount === 1 ? "approvalView.attachmentsOne" : "approvalView.attachmentsMany", { n: item.attachmentCount })}
                              aria-label={t(item.attachmentCount === 1 ? "approvalView.attachmentsOne" : "approvalView.attachmentsMany", { n: item.attachmentCount })}
                              role="img"
                            >
                              <span aria-hidden>
                                <Svg type="paperclip" width="14px" height="14px" />
                              </span>
                              {item.attachmentCount >= 2
                                ? item.attachmentCount
                                : null}
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td>
                        {item.respondentName || "—"}
                        {item.respondentId ? ` (${item.respondentId})` : ""}
                      </td>
                      <td>
                        {shownStepLabel(item.stepLabel) || "—"}
                        {item.currentApproverName
                          ? ` · ${item.currentApproverName}`
                          : ""}
                      </td>
                      <td
                        className={
                          item.status === "pending" && item.waitingDays >= 3
                            ? style.sheetApprovalWaitingWarn
                            : undefined
                        }
                      >
                        {item.status === "pending"
                          ? formatWaitingLabel(item.waitingDays)
                          : "—"}
                      </td>
                      <td>{formatSubmittedAt(item.submittedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {hiddenItemCount > 0 && (
              <div
                className={`${style.sheetApprovalMore} ${style.noPrint} ${NO_PRINT_CLASS}`}
              >
                <Button
                  type="ghost"
                  disabled={list.loadingMore}
                  onClick={() => list.loadMore()}
                >
                  {list.loadingMore
                    ? t("approvalView.loadingMore")
                    : t("approvalView.more", { shown: visibleItems.length, total: list.total })}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {activeRowId && (
        <Popup
          title={`${form.title || t("approvalView.fallbackForm")} · ${
            !popupItem || isReadonlyPopup
              ? t("approvalView.progress")
              : shownStepLabel(popupItem.stepLabel) || t("approvalView.approve")
          }`}
          setState={(v: boolean) => {
            if (!v && !busy) setActiveRowId(null);
          }}
          closeBtn={!busy}
          contentScroll
          style={{
            maxWidth: "min(960px, 96vw)",
            width: "100%",
          }}
          footer={
            <div className={style.sheetApprovalPopupFooter}>
              <div className={style.sheetApprovalPopupNav}>
                <Button
                  type="ghost"
                  disabled={busy || activeIndex <= 0}
                  onClick={() => {
                    const prev = visibleItems[activeIndex - 1];
                    if (prev) openItem(prev);
                  }}
                >
                  {t("approvalView.prev")}
                </Button>
                <Button
                  type="ghost"
                  disabled={
                    busy ||
                    activeIndex < 0 ||
                    activeIndex >= visibleItems.length - 1
                  }
                  onClick={() => {
                    const next = visibleItems[activeIndex + 1];
                    if (next) openItem(next);
                  }}
                >
                  {t("approvalView.next")}
                </Button>
              </div>
              <div className={style.sheetApprovalPopupActions}>
                {activeItem && canReuseDocument && onReuseDocument && (
                  <Button
                    type="ghost"
                    disabled={busy}
                    onClick={() => onReuseDocument(activeItem.row)}
                    ariaLabel={t("renderer.action.reuse")}
                  >
                    {t("renderer.action.reuseShort")}
                  </Button>
                )}
                {activeItem &&
                  onEditRow &&
                  canEditRow?.(activeItem.row) && (
                    <Button
                      type="ghost"
                      disabled={busy}
                      onClick={() => onEditRow(activeItem.row)}
                    >
                      {t("approvalView.edit")}
                    </Button>
                  )}
                <Button
                  type="ghost"
                  disabled={busy}
                  onClick={() => setActiveRowId(null)}
                >
                  {t("approvalView.close")}
                </Button>
              </div>
            </div>
          }
        >
          <div className={style.approvalPopupBody}>
            {!activeItem ? (
              <div className={style.sheetEmpty} role="status">
                {t("approvalView.docLoading")}
              </div>
            ) : (
            <div className={style.rendererBody}>
              <div className={style.readonlyBanner}>
                <div className={style.readonlyBannerText}>
                  <strong>
                    {activeItem.respondentName || t("approvalView.submitter")}
                    {activeItem.respondentId
                      ? ` (${activeItem.respondentId})`
                      : ""}
                  </strong>
                  <span>{t("approvalView.submittedAt", { time: formatSubmittedAt(activeItem.submittedAt) })}</span>
                </div>
              </div>

              {fields
                .filter((f) => f.type !== "approval")
                .map((field) => (
                  <div key={field._id} className={style.questionItem}>
                    {!!field.label?.trim() && (
                      <div className={style.questionLabel}>
                        <span className={style.questionLabelText}>
                          {field.label}
                        </span>
                      </div>
                    )}
                    <div className={style.docViewValue}>
                      {renderFieldValue(field)}
                    </div>
                  </div>
                ))}

              <SheetApprovalDocSection
                field={activeItem.field}
                row={activeItem.row}
                currentUserId={currentUserId}
                reason={popupReason}
                onReasonChange={setPopupReason}
                onApprove={() => handleSingleDecide("approved")}
                onReject={() => handleSingleDecide("rejected")}
                onCancel={handleCancelApproval}
                actionsDisabled={busy}
              />
            </div>
            )}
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

export default SheetApprovalView;
