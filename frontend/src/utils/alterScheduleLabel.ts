export type TAlterScheduleSpec = {
  kind?: string;
  time?: string;
  weekdays?: number[];
  onceAt?: string;
};

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

/** 저장된 시각을 그 예약의 시간대 벽시계로(날짜·시각 칸 값 「2026-12-30T10:00」). 브라우저 시간대로 잘라 9시간 어긋났다(#2649). */
export const wallTimeInZone = (iso?: string, zone = "Asia/Seoul") => {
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
  if (!schedule?.kind) return "시각 없음";
  const zone = timezone || "Asia/Seoul";
  if (schedule.kind === "daily") return `매일 ${schedule.time || ""} (${zone})`;
  if (schedule.kind === "weekly") {
    const days = (schedule.weekdays || [])
      .map((day) => WEEKDAY[day] || "")
      .filter(Boolean)
      .join(", ");
    return `매주 ${days} ${schedule.time || ""} (${zone})`;
  }
  if (schedule.kind === "once") {
    const at = schedule.onceAt ? new Date(schedule.onceAt) : null;
    const label =
      at && !Number.isNaN(at.getTime())
        ? at.toLocaleString("ko-KR", { timeZone: zone })
        : "시각 미정";
    return `한 번 ${label} (${zone})`;
  }
  return "시각 없음";
};

const EVENT_LABEL: Record<string, string> = {
  approval_requested: "결재 요청",
  form_submitted: "제출",
  form_posted: "양식 게시",
  calendar_created: "일정",
  dm_received: "1:1 메시지",
};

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
    onBoards && filters.boardIds?.length ? `보드 ${filters.boardIds.length}개` : "",
    onBoards && filters.formIds?.length ? `양식 ${filters.formIds.length}개` : "",
    types.includes("dm_received") && filters.senderUserIds?.length
      ? `보낸 사람 ${filters.senderUserIds.length}명`
      : "",
  ].filter(Boolean);
  return parts.length ? ` · 조건: ${parts.join(", ")}` : "";
};

export const describeAlterRoutine = (row?: {
  trigger?: string;
  event?: TRoutineEvent;
  schedule?: TAlterScheduleSpec | null;
  timezone?: string;
} | null) => {
  if (row?.trigger === "event") {
    const names = (row.event?.types || [])
      .map((type) => EVENT_LABEL[type] || type)
      .join(", ");
    const minutes = Math.round((row.event?.debounceMs || 15 * 60 * 1000) / 60000);
    return `이벤트 · ${names || "종류 없음"} · ${minutes}분 모아서${describeFilters(row.event)}`;
  }
  return describeAlterSchedule(row?.schedule, row?.timezone);
};

export const alterScheduleStatusLabel = (status?: string) => {
  if (status === "ok") return "완료";
  if (status === "skipped") return "건너뜀";
  if (status === "error") return "실패";
  if (status === "running") return "실행 중";
  return "아직 없음";
};
