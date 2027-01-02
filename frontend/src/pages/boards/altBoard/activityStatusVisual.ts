import i18n from "i18n";
import { TAltForm } from "types/altForm";
import { TAltSheetRow } from "types/altSheet";
import { isApprovalRejected } from "utils/approvalRejected";
import { estimateWeekdayOccurrenceCount } from "./weekdaySchedule";

export type TActivityPeriodKind = "open" | "scheduled" | "closed";

type TActivityStatusKey =
  | "draft"
  | "direct"
  | "closed"
  | "scheduled"
  | "submitted"
  | "rejected"
  | "openRequired"
  | "openOptional";

/** 카드 리드 배경 톤 */
export type TActivityLeadTone =
  | "draft"
  | "pending"
  | "submitted"
  | "closed"
  | "scheduled"
  | "info"
  | "warning";

/** 텍스트 뱃지 종류 */
export type TActivityBadgeKind =
  | "draft"
  | "direct"
  | "closed"
  | "scheduled"
  | "submitted"
  | "pending"
  | "optional";

export type TActivityStatusVisual = {
  icon: string;
  leadTone: TActivityLeadTone;
  badgeKind: TActivityBadgeKind;
};

/** 필터 칩용 (전체·할 일·상태) */
export type TActivityChipKey =
  | "all"
  | "todo"
  | "open"
  | "submitted"
  | "closed"
  | "scheduled"
  | "draft"
  | "direct";

export type TActivityChipVisual = {
  icon: string;
  /** boards.module.scss filterChipTone* 접미사 */
  tone: string;
};

export const getActivityPeriodKind = (
  form: TAltForm
): TActivityPeriodKind => {
  const now = new Date();
  if (form.settings.closeAt && new Date(form.settings.closeAt) < now) {
    return "closed";
  }
  if (form.settings.openAt && new Date(form.settings.openAt) > now) {
    return "scheduled";
  }
  return "open";
};

/** 필수+복수일 때 목표 제출 횟수. 해당 아니면 null */
export const getRequiredResponseCount = (
  form: TAltForm | null | undefined
): number | null => {
  if (!form) return null;
  if (form.settings?.requiredMode !== true) return null;
  if (!form.settings?.allowMultipleResponses) return null;
  // 요일마다면 실제로 열리는 회차 수(#2632, 서버 getRequiredResponseCount와 같은 규칙)
  const n = Number(estimateWeekdayOccurrenceCount(form.settings) ?? form.settings.requiredResponseCount);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.floor(n);
};

/** 낼 수 있는 횟수를 쓴 응답 수. 한 번만 내는 활동에서 반려된 응답은 세지 않아 새로 낼 수 있다(서버 services/sheetRowDraft.js의 spentRows와 같은 규칙). */
export const spentResponseCount = (form: TAltForm | null | undefined, submittedRows: TAltSheetRow[]): number =>
  form?.settings?.allowMultipleResponses
    ? submittedRows.length
    : submittedRows.filter((row) => !isApprovalRejected(row, form?.fields)).length;

/** 낼 수 있는 만큼 다 냈는가: 한 번만 내는 활동은 한 번, 필수로 여러 번 내는 활동은 목표 횟수. */
export const isResponseQuotaUsed = (form: TAltForm, submittedCount: number): boolean => {
  if (!form.settings?.allowMultipleResponses) return submittedCount > 0;
  const target = getRequiredResponseCount(form);
  return target != null && submittedCount >= target;
};

/** 지금 낼 몫을 냈는가. 반려돼 새로 낼 수 있으면 낸 것으로 보지 않는다. */
export const isSubmittedNow = (form: TAltForm): boolean => !!form.mySubmitted && !form.myRejected;

const getActivityStatusKey = (form: TAltForm): TActivityStatusKey => {
  if (form.isDraft) return "draft";
  if (form.settings.directInputMode) return "direct";
  const period = getActivityPeriodKind(form);
  if (period === "closed") return "closed";
  if (period === "scheduled") return "scheduled";
  if (form.myRejected) return "rejected";
  if (form.mySubmitted) return "submitted";
  if (form.myRespondent === false) return "openOptional";
  if (form.settings?.requiredMode === true) return "openRequired";
  return "openOptional";
};

/**
 * 칩·카드 리드·뱃지가 공유하는 상태 시각 맵
 * - warning: 결재(할 일)·직접입력 (아이콘으로 구분)
 * - error/pending: 필수·미제출만
 * - draft: 비공개 중립
 */
export const ACTIVITY_STATUS_VISUAL: Record<
  TActivityStatusKey,
  TActivityStatusVisual
> = {
  draft: { icon: "settings", leadTone: "draft", badgeKind: "draft" },
  direct: { icon: "table", leadTone: "warning", badgeKind: "direct" },
  closed: { icon: "archive", leadTone: "closed", badgeKind: "closed" },
  scheduled: {
    icon: "calender",
    leadTone: "scheduled",
    badgeKind: "scheduled",
  },
  submitted: {
    icon: "checkboxChecked",
    leadTone: "submitted",
    badgeKind: "submitted",
  },
  rejected: { icon: "undo", leadTone: "pending", badgeKind: "pending" },
  openRequired: { icon: "time", leadTone: "pending", badgeKind: "pending" },
  openOptional: { icon: "time", leadTone: "info", badgeKind: "optional" },
};

export const ACTIVITY_CHIP_VISUAL: Record<
  TActivityChipKey,
  TActivityChipVisual
> = {
  all: { icon: "list", tone: "All" },
  todo: { icon: "list_check", tone: "Approval" },
  // 진행중 칩: info (선택·필수 묶음). 필수 강조는 카드 뱃지「필수」에 맡김
  open: { icon: "time", tone: "Optional" },
  submitted: {
    icon: "checkboxChecked",
    tone: "Submitted",
  },
  closed: { icon: "archive", tone: "Closed" },
  scheduled: { icon: "calender", tone: "Scheduled" },
  draft: { icon: "settings", tone: "Draft" },
  direct: { icon: "table", tone: "Direct" },
};

/** 칩·뱃지에 보이는 이름. 사전(boards:activity.chip.<key>)에서 찾는다. */
export const activityChipLabel = (key: TActivityChipKey): string =>
  i18n.t(`boards:activity.chip.${key}`);

export const getActivityStatusVisual = (
  form: TAltForm
): TActivityStatusVisual => ACTIVITY_STATUS_VISUAL[getActivityStatusKey(form)];

export const getActivityBadgeLabel = (form: TAltForm): string => {
  const key = getActivityStatusKey(form);
  switch (key) {
    case "draft":
    case "direct":
    case "closed":
    case "scheduled":
      return activityChipLabel(key);
    case "submitted":
      if (form.settings?.allowMultipleResponses) {
        const mine = form.myResponseCount ?? 0;
        const target = getRequiredResponseCount(form);
        if (target != null) {
          return i18n.t("boards:activity.badge.submittedCount", {
            done: mine,
            total: target,
          });
        }
        return i18n.t("boards:activity.badge.submittedN", { done: mine });
      }
      return activityChipLabel("submitted");
    case "rejected":
      return i18n.t("boards:activity.badge.rejected");
    case "openOptional":
      if (form.myRespondent === false) return "";
      return i18n.t("boards:activity.badge.optional");
    case "openRequired": {
      const target = getRequiredResponseCount(form);
      const mine = form.myResponseCount ?? 0;
      if (target != null) {
        return i18n.t("boards:todo.requiredCount", { done: mine, total: target });
      }
      return i18n.t("boards:todo.unsubmitted");
    }
    default:
      return "";
  }
};
