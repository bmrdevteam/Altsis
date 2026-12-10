/** 선생님 예약 실행(시간 예약과 이벤트 예약). 서버는 점유·제안 같은 내부 필드를 빼고 보낸다. */
export type TAlterScheduleSpec = {
  kind: "once" | "daily" | "weekly";
  time?: string;
  weekdays?: number[];
  onceAt?: string;
};

export type TAlterScheduleRun = {
  at?: string;
  status?: string;
  summary?: string;
  toolNames?: string[];
  /** 도구의 화면 이름. 서버가 도구 id 옆에 붙여 보낸다. */
  toolLabels?: string[];
  eventCount?: number;
};

export type TAlterScheduleEvent = {
  types?: string[];
  debounceMs?: number;
  dmOptIn?: boolean;
  filters?: {
    boardIds?: string[];
    formIds?: string[];
    senderUserIds?: string[];
    calendarScope?: string;
  };
};

export type TAlterSchedule = {
  _id: string;
  title: string;
  prompt: string;
  schedule: TAlterScheduleSpec;
  timezone?: string;
  enabled: boolean;
  nextRunAt?: string;
  lastRunAt?: string;
  lastStatus?: string;
  lastResultSummary?: string;
  createdVia?: string;
  trigger?: "time" | "event";
  event?: TAlterScheduleEvent;
  pendingCount?: number;
  runs?: TAlterScheduleRun[];
};

export type TAlterScheduleLimits = {
  perUser: number;
  eventRoutines: number;
  routineRunsPerDay: number;
  userEventRunsPerDay: number;
};

export type TAlterScheduleInput = {
  season: string;
  title: string;
  prompt: string;
  timezone: string;
} & (
  | { trigger: "time"; schedule: TAlterScheduleSpec }
  | { trigger: "event"; event: TAlterScheduleEvent }
);
