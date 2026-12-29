import i18n from "i18n";
import { intlLocale, weekdayLabel } from "i18n/format";
import { DEFAULT_TIME_ZONE } from "i18n/schoolTime";

export type TAlterScheduleSpec = {
  kind?: string;
  time?: string;
  weekdays?: number[];
  onceAt?: string;
};

/** 저장된 시각을 그 예약의 시간대 벽시계로(날짜·시각 칸 값 「2026-12-30T10:00」). 브라우저 시간대로 잘라 9시간 어긋났다(#2649). */
export const wallTimeInZone = (iso?: string, zone = DEFAULT_TIME_ZONE) => {
  const at = iso ? new Date(iso) : null;
  if (!at || Number.isNaN(at.getTime())) return "";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(at)
      .map((part) => [part.type, part.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

export const describeAlterSchedule = (
  schedule?: TAlterScheduleSpec | null,
  timezone?: string
) => {
  if (!schedule?.kind) return i18n.t("common:sched.noTime");
  const zone = timezone || DEFAULT_TIME_ZONE;
  const time = schedule.time || "";
  if (schedule.kind === "daily") return i18n.t("common:sched.daily", { time, zone });
  if (schedule.kind === "weekly") {
    const days = (schedule.weekdays || [])
      .map((day) => (Number.isInteger(day) && day >= 0 && day <= 6 ? weekdayLabel(day) : ""))
      .filter(Boolean)
      .join(", ");
    return i18n.t("common:sched.weekly", { days, time, zone });
  }
  if (schedule.kind === "once") {
    const at = schedule.onceAt ? new Date(schedule.onceAt) : null;
    const label =
      at && !Number.isNaN(at.getTime())
        ? at.toLocaleString(intlLocale(), { timeZone: zone })
        : i18n.t("common:sched.undecided");
    return i18n.t("common:sched.once", { label, zone });
  }
  return i18n.t("common:sched.noTime");
};

const EVENT_TYPES = ["approval_requested", "form_submitted", "form_posted", "calendar_created", "dm_received"] as const;
type TEventType = (typeof EVENT_TYPES)[number];
/** 이벤트 종류의 이름(지금 화면 언어). 모르는 종류는 값 그대로. */
const eventLabel = (type: string) =>
  (EVENT_TYPES as readonly string[]).includes(type) ? i18n.t(`common:sched.event.${type as TEventType}` as const) : type;

type TRoutineEvent = {
  types?: string[];
  debounceMs?: number;
  filters?: {
    boardIds?: string[];
    formIds?: string[];
    senderUserIds?: string[];
  };
};

/** 보드·양식 조건이 적용되는 이벤트. 서버의 판정과 같게 둔다. */
const BOARD_EVENT_TYPES = ["approval_requested", "form_submitted", "form_posted"];

/**
 * 좁혀 둔 조건을 한 줄로. 조건이 걸려 있는데 보이지 않으면 예약이 왜 조용한지 알 수 없다.
 * 그 조건이 적용되는 이벤트를 골랐을 때만 적는다.
 */
const describeFilters = (event?: TRoutineEvent) => {
  const types = event?.types || [];
  const filters = event?.filters || {};
  const onBoards = types.some((type) => BOARD_EVENT_TYPES.includes(type));
  const parts = [
    onBoards && filters.boardIds?.length ? i18n.t("common:sched.boards", { n: filters.boardIds.length }) : "",
    onBoards && filters.formIds?.length ? i18n.t("common:sched.forms", { n: filters.formIds.length }) : "",
    types.includes("dm_received") && filters.senderUserIds?.length
      ? i18n.t("common:sched.senders", { n: filters.senderUserIds.length })
      : "",
  ].filter(Boolean);
  return parts.length ? i18n.t("common:sched.filters", { parts: parts.join(", ") }) : "";
};

export const describeAlterRoutine = (row?: {
  trigger?: string;
  event?: TRoutineEvent;
  schedule?: TAlterScheduleSpec | null;
  timezone?: string;
} | null) => {
  if (row?.trigger === "event") {
    const names = (row.event?.types || [])
      .map(eventLabel)
      .join(", ");
    const minutes = Math.round((row.event?.debounceMs || 15 * 60 * 1000) / 60000);
    return i18n.t("common:sched.eventLine", { names: names || i18n.t("common:sched.noKind"), minutes, filters: describeFilters(row.event) });
  }
  return describeAlterSchedule(row?.schedule, row?.timezone);
};

export const alterScheduleStatusLabel = (status?: string) => {
  if (status === "ok") return i18n.t("common:sched.status.ok");
  if (status === "skipped") return i18n.t("common:sched.status.skipped");
  if (status === "error") return i18n.t("common:sched.status.error");
  if (status === "running") return i18n.t("common:sched.status.running");
  return i18n.t("common:sched.status.none");
};
