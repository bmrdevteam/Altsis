import i18n from "i18n";
import { formatLongDay, weekdayLabel } from "i18n/format";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import React, { memo, useEffect, useMemo, useRef, useState } from "react";
import Svg from "../../assets/svg/Svg";
import style from "./calendar.module.scss";

import Select from "components/select/Select";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import {
  Calendar,
  DateItem,
  EventItem,
} from "./calendarData";

import WeeklyView from "./view/WeeklyViewer/Index";
import MonthlyView from "./view/MonthlyViewer/Index";
import Loading from "components/loading/Loading";
import EventPopup from "./view/EventPopup/Index";
import SettingPopup from "./view/SettingPopup/Index";
import EventFormPopup, {
  EventFormData,
} from "./view/EventFormPopup/Index";
import useRegisterAlterCalendar, { OTHER_CALENDAR_ALTER_LABEL } from "hooks/useRegisterAlterCalendar";
import { useTheme } from "contexts/themeContext";
import AgendaPanel from "./view/AgendaPanel/Index";
import useAgendaPanel from "./useAgendaPanel";
import { Agenda, buildAgenda } from "./calendarAgenda";
import { allDayKey, dayStartAfter, dayStartInstant, queryRange, textWeekday, todayKey, visibleRange } from "./calendarTime";
import { anchorDay, loadViewMode, periodStart, saveViewMode, shiftPeriod, weekOfMonth } from "./calendarNav";
import { occurrencePayload, wholeEventPayload } from "./eventPayload";

type Props = {
  userId?: string;
  readOnly?: boolean;
  /** Alter chat에 표시할 캘린더 라벨 (조회 대상 일정 등) */
  alterLabel?: string;
};

type Mode = "day" | "week" | "month";

const MODES: Mode[] = ["day", "week", "month"];
/** 보기 이름. 화면 언어를 따르므로 그릴 때 부른다. */
const modeOptions = () => MODES.map((value) => ({ text: i18n.t(`common:cal.mode.${value}`), value }));

const VISIBILITY_KEY = "calendarVisibility";

const getVisibility = (): Record<string, boolean> => {
  try {
    const stored = window.localStorage.getItem(VISIBILITY_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return {};
};

/**
 * 계정에 저장된 숨김 캘린더를 이 브라우저의 표시 설정에 맞춘다(#770). 바뀌었으면 true.
 * 계정에 아직 없으면(null) 이 브라우저의 숨김을 계정에 올린다.
 */
const syncHiddenCalendars = (
  hidden: string[] | null,
  upload: (hidden: string[]) => Promise<unknown>
): boolean => {
  const before = getVisibility();
  if (!Array.isArray(hidden)) {
    const local = Object.keys(before).filter((k) => before[k] === false);
    if (local.length) upload(local).catch(() => {});
    return false;
  }
  const next: Record<string, boolean> = Object.fromEntries(
    hidden.map((k) => [k, false])
  );
  const sameKeys = (a: Record<string, boolean>, b: Record<string, boolean>) =>
    Object.keys(a)
      .filter((k) => a[k] === false)
      .sort()
      .join() ===
    Object.keys(b)
      .filter((k) => b[k] === false)
      .sort()
      .join();
  if (sameKeys(before, next)) return false;
  window.localStorage.setItem(VISIBILITY_KEY, JSON.stringify(next));
  return true;
};

const formatPeriod = (period?: { start?: string; end?: string }): string => {
  if (!period?.start || !period?.end) return "";
  // 학기 기간은 날짜다(Date에 담긴 날짜).
  const fmt = (d: string) => {
    const [year, month, day] = allDayKey(d).split("-").map(Number);
    return i18n.t("common:cal.periodDay", { year, month, day });
  };
  return i18n.t("common:cal.period", { start: fmt(period.start), end: fmt(period.end) });
};

const getHeaderLabels = (
  dateItem: DateItem,
  mode: Mode,
  registration?: any,
  season?: any
): { title: string; subTitle: string } => {
  const periodText = formatPeriod(season?.period);
  const semesterLabel =
    registration?.year && registration?.term
      ? `${registration.year} ${registration.term}${periodText ? ` ${periodText}` : ""}`
      : "";

  switch (mode) {
    case "day":
      return {
        title: `${dateItem.formatText(4)}`,
        subTitle: semesterLabel,
      };
    case "week": {
      const { year, month, week } = weekOfMonth(dateItem, new DateItem({}));
      const dateRange = `${dateItem.formatText(3)} ~ ${dateItem
        .getDateItemAfter(6)
        .formatText(3)}`;
      return {
        title: i18n.t("common:cal.weekTitle", { ym: formatLongDay({ year, month, day: 1 }, "ym"), n: week }),
        subTitle: semesterLabel || dateRange,
      };
    }
    case "month":
      return {
        title: `${dateItem.formatText(2)}`,
        subTitle: semesterLabel,
      };
  }
  return { title: "", subTitle: "" };
};

const Viewer = memo(
  ({
    mode,
    calendar,
    dateItem,
    isMounted,
    setEvent,
    setIsEventPopupActive,
    onClickCreate,
    customCategoryColors,
    referenceTime,
    visibleDays,
  }: {
    mode: Mode;
    calendar: Calendar;
    dateItem: DateItem;
    isMounted: boolean;
    setEvent: React.Dispatch<React.SetStateAction<EventItem | undefined>>;
    setIsEventPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
    onClickCreate?: (date: string, time?: string) => void;
    customCategoryColors?: Record<string, string>;
    referenceTime?: string | null;
    visibleDays?: number[];
  }) => {
    const onClickEventHandler = (event: EventItem) => {
      setEvent(event);
      setIsEventPopupActive(true);
    };

    const handleClickCreateWeekly = (date: string, time: string) => {
      onClickCreate?.(date, time);
    };

    const handleClickCreateMonthly = (date: string) => {
      onClickCreate?.(date);
    };

    const viewerEventMap = useMemo(() => {
      if (!calendar) return undefined;
      if (mode === "day") return calendar.getEventMap(dateItem, dateItem);
      if (mode === "week") {
        const fullMap = calendar.getEventMap(dateItem, dateItem.getDateItemAfter(6));
        if (!fullMap || !visibleDays || visibleDays.length === 7) return fullMap;
        // Filter out hidden days
        const filtered = new Map<string, EventItem[]>();
        Array.from(fullMap.entries()).forEach(([dateStr, events]) => {
          if (visibleDays.includes(textWeekday(dateStr))) {
            filtered.set(dateStr, events);
          }
        });
        return filtered;
      }
      if (mode === "month") return calendar.getFullMonthlyEventMap(dateItem);
      return undefined;
    }, [calendar, mode, dateItem, visibleDays]);

    if (mode === "day") {
      return (
        <WeeklyView
          eventMap={viewerEventMap}
          isMounted={isMounted}
          dayList={[weekdayLabel(dateItem.weekday())]}
          onClickEvent={onClickEventHandler}
          onClickCreate={handleClickCreateWeekly}
          customCategoryColors={customCategoryColors}
          referenceTime={referenceTime}
        />
      );
    }

    if (mode === "week") {
      const allDays = [0, 1, 2, 3, 4, 5, 6].map(weekdayLabel);
      const filteredDayList =
        visibleDays && visibleDays.length < 7
          ? allDays.filter((_, idx) => visibleDays.includes(idx))
          : allDays;

      return (
        <WeeklyView
          eventMap={viewerEventMap}
          isMounted={isMounted}
          dayList={filteredDayList}
          onClickEvent={onClickEventHandler}
          onClickCreate={handleClickCreateWeekly}
          customCategoryColors={customCategoryColors}
          referenceTime={referenceTime}
        />
      );
    }
    if (mode === "month") {
      return (
        <MonthlyView
          year={dateItem.yyyy}
          month={dateItem.mm}
          eventMap={viewerEventMap}
          onClickEvent={onClickEventHandler}
          onClickCreate={handleClickCreateMonthly}
          customCategoryColors={customCategoryColors}
        />
      );
    }
    return <></>;
  }
);

const CALENDAR_SETTINGS_KEY = "calendarSettings";

const getCalendarSettings = (): {
  visibleDays: number[];
  referenceTime: string | null;
  categoryColors: Record<string, string>;
} => {
  try {
    const stored = window.localStorage.getItem(CALENDAR_SETTINGS_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return {
    visibleDays: [0, 1, 2, 3, 4, 5, 6],
    referenceTime: null,
    categoryColors: {},
  };
};

const saveCalendarSettings = (settings: {
  visibleDays: number[];
  referenceTime: string | null;
  categoryColors: Record<string, string>;
}) => {
  window.localStorage.setItem(
    CALENDAR_SETTINGS_KEY,
    JSON.stringify(settings)
  );
};

const Calender = (props: Props) => {
  const { currentRegistration, currentSchool, currentUser, currentSeason } = useAuth();
  const { CalendarEventAPI, CalendarSettingAPI } = useAPIv2();
  const isModernStyle = useTheme().designStyle === "modern";
  // 새 디자인: 내 일정 화면에만 오른쪽 "오늘·다가오는 일정" 패널
  const showAgenda = isModernStyle && !props.readOnly && !props.userId;
  const { layoutRef, isNarrow, isOpen: isAgendaOpen, unreadCount, toggle: toggleAgenda, showCalendar } = useAgendaPanel(showAgenda);
  const agendaVisible = showAgenda && isAgendaOpen;
  const [agenda, setAgenda] = useState<Agenda>();
  /** 지금 보는 학교와 학기. 바뀌면 일정을 새로 읽고, 늦게 온 앞 학기의 답은 버린다 */
  const scope = `${currentSchool?._id ?? ""}|${currentRegistration?.season ?? ""}`;
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  /** 수업 일정을 맞춰 본 학교와 학기 */
  const syncedScopeRef = useRef("");

  const [mode, setMode] = useState<Mode>(loadViewMode);

  // Calendar settings (visibleDays, referenceTime, categoryColors)
  const [calendarSettings, setCalendarSettings] = useState(getCalendarSettings());

  const [calendar, setCalendar] = useState<Calendar>();
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isMounted, setIsMounted] = useState(true);

  const today = new DateItem({});
  // 보이는 기간의 첫날. 보던 날(focusRef)과 보기에서 정해진다.
  const [dateItem, setDateItem] = useState<DateItem>(() => periodStart(today, mode));
  const focusRef = useRef<DateItem>(today);

  // Cache for avoiding redundant fetches
  const rawEventsRef = useRef<any[]>([]);
  const cachedRangeRef = useRef<{ start: string; end: string } | null>(null);
  // 기간을 넘길 때마다 하나씩 는다. 늦게 온 앞 기간의 답이 지금 기간을 덮지 않게 한다
  const latestLoadRef = useRef(0);

  // 지금 보이거나 읽고 있는 기간. 뒤에서 다시 읽을 때 쓴다
  const currentDateRef = useRef<DateItem>(dateItem);
  const currentModeRef = useRef<Mode>(mode);

  const [isEventPopupActive, setIsEventPopupActive] = useState<boolean>(false);
  const [event, setEvent] = useState<EventItem>();

  const [isSettingPopupActive, setIsSettingPopupActive] =
    useState<boolean>(false);

  const [isEventFormPopupActive, setIsEventFormPopupActive] =
    useState<boolean>(false);
  // 반복 회차에서 수정을 누르면 적용 범위와 그 회차(#762).
  const [editingOccurrence, setEditingOccurrence] = useState<
    { applyTo: "this" | "series"; occurrence: string } | undefined
  >(undefined);
  const [eventFormMode, setEventFormMode] = useState<"create" | "edit">(
    "create"
  );
  const [eventFormDefaults, setEventFormDefaults] = useState<
    EventFormData | undefined
  >();
  const [editingEventId, setEditingEventId] = useState<string | undefined>();

  const filterEventsByVisibility = (events: any[]): any[] => {
    const vis = getVisibility();
    return events.filter((e) => {
      // Determine the category key
      let categoryKey: string;
      if (e.sourceType === "enrollment") categoryKey = "enrollments";
      else if (e.sourceType === "syllabus") categoryKey = "mentorings";
      else if (e.sourceType === "memo") categoryKey = "memos";
      else if (e.scope === "school") categoryKey = "schoolCalendar";
      else categoryKey = "personalCalendar";

      // Check custom calendar visibility
      if (e.calendarId) {
        const customKey = `custom_${e.calendarId}`;
        if (vis[customKey] === false) return false;
      }

      // Default to visible if not explicitly set to false
      return vis[categoryKey] !== false;
    });
  };

  const getVisibleViewRange = (targetDate: DateItem, viewMode: Mode) =>
    visibleRange(targetDate, viewMode, targetDate.getDateItemAfter(6));

  useRegisterAlterCalendar({
    // readOnly(타인 일정 조회)여도 화면에 로드된 일정은 Alter가 참고할 수 있음
    enabled: true,
    label: props.alterLabel || (props.userId ? OTHER_CALENDAR_ALTER_LABEL : undefined),
    getEvents: () => filterEventsByVisibility(rawEventsRef.current || []),
    getVisibleRange: () =>
      getVisibleViewRange(currentDateRef.current, currentModeRef.current),
  });

  const getQueryRange = (targetDate: DateItem, viewMode: Mode) =>
    queryRange(targetDate, viewMode, {
      from: targetDate.getDateItemBefore(35),
      to: targetDate.getDateItemAfter(41),
    });

  const buildCalendarFromEvents = (
    rawEvents: any[],
    startDate: string,
    endDate: string
  ) => {
    const calendar = new Calendar({ startDate, endDate });
    const filtered = filterEventsByVisibility(rawEvents);

    const schoolEvents = filtered.filter((e: any) => e.scope === "school");
    const personalEvents = filtered.filter(
      (e: any) => e.scope === "personal"
    );

    if (schoolEvents.length > 0) {
      calendar.addCustomEvents(schoolEvents, "schoolCalendar");
    }
    if (personalEvents.length > 0) {
      calendar.addCustomEvents(personalEvents, "personalCalendar");
    }
    calendar.mergeConsecutiveRecurrenceInstances();
    return calendar;
  };

  const fetchAndBuildCalendar = async (
    targetDate: DateItem,
    viewMode: Mode
  ) => {
    const range = getQueryRange(targetDate, viewMode);
    const startDate = range.start.toISOString();
    const endDate = range.end.toISOString();
    const load = latestLoadRef.current;

    const { calendarEvents } = await CalendarEventAPI.RCalendarEvents({
      query: {
        startDate,
        endDate,
        ...(currentSchool ? { school: currentSchool._id } : {}),
        ...(props.userId ? { user: props.userId } : {}),
      },
    });

    if (load !== latestLoadRef.current) return;
    rawEventsRef.current = calendarEvents;
    cachedRangeRef.current = { start: startDate, end: endDate };

    const calendar = buildCalendarFromEvents(
      calendarEvents,
      startDate,
      endDate
    );
    setCalendar(calendar);
  };

  const updateCalendar = async (
    targetDate: DateItem,
    viewMode: Mode,
    forceRefetch: boolean = false
  ) => {
    setIsLoading(true);
    currentDateRef.current = targetDate;
    currentModeRef.current = viewMode;
    const load = ++latestLoadRef.current;

    const range = getQueryRange(targetDate, viewMode);
    const startDate = range.start.toISOString();
    const endDate = range.end.toISOString();

    // Check if cached data covers the needed range
    const cached = cachedRangeRef.current;
    if (
      !forceRefetch &&
      cached &&
      startDate >= cached.start &&
      endDate <= cached.end &&
      rawEventsRef.current.length > 0
    ) {
      // Use cached data
      const calendar = buildCalendarFromEvents(
        rawEventsRef.current,
        cached.start,
        cached.end
      );
      setCalendar(calendar);
      setIsLoading(false);
      return;
    }

    try {
      // Fetch existing events immediately to show UI fast
      await fetchAndBuildCalendar(targetDate, viewMode);
    } catch (err) {
      ALERT_ERROR(err);
    }

    if (load !== latestLoadRef.current) return; // 그사이 다른 기간으로 넘겼다. 나머지는 그쪽이 한다
    setIsLoading(false);

    // Background sync: update enrollment/syllabus/memo events without blocking UI
    if (syncedScopeRef.current !== scope && currentRegistration?.season) {
      syncedScopeRef.current = scope;
      CalendarEventAPI.SyncCalendarEvents({
        data: {
          season: currentRegistration.season,
          ...(props.userId ? { targetUser: props.userId } : {}),
        },
      })
        .then(async (res) => {
          if (scopeRef.current !== scope) return; // 그사이 학교나 학기를 바꿨다
          // Re-fetch only if sync actually changed something
          if (res.synced > 0 || res.updated > 0 || res.removed > 0) {
            try {
              // Use refs to get current view state (not stale closure)
              await fetchAndBuildCalendar(
                currentDateRef.current,
                currentModeRef.current
              );
            } catch {}
          }
        })
        .catch((err: any) => {
          if (err?.response?.data?.message !== "REGISTRATION_NOT_FOUND") {
            ALERT_ERROR(err);
          }
        });
    }
  };

  const handleEventFormSave = async (formData: EventFormData) => {
    try {
      if (eventFormMode !== "edit" || !editingEventId) {
        await CalendarEventAPI.CCalendarEvent({
          data: { ...wholeEventPayload(formData), school: currentSchool?._id },
        });
      } else if (editingOccurrence?.applyTo === "this") {
        await CalendarEventAPI.UCalendarEvent({
          params: { _id: editingEventId },
          data: occurrencePayload(formData, editingOccurrence.occurrence),
        });
      } else {
        await CalendarEventAPI.UCalendarEvent({
          params: { _id: editingEventId },
          data: { ...editingOccurrence, ...wholeEventPayload(formData) },
        });
      }

      setIsEventFormPopupActive(false);
      setEditingEventId(undefined);
      setEditingOccurrence(undefined);
      setEventFormDefaults(undefined);
      updateCalendar(dateItem, mode, true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleEventEdit = (eventItem: EventItem, applyTo?: "this" | "series") => {
    setIsEventPopupActive(false);

    // Parse event data into form defaults
    // 날마다 나뉜 칸이 아니라 일정 전체의 시작·끝으로 채운다. 칸으로 채우면 여러 날 일정이 저장 때 잘렸다(#780).
    const startParts = (eventItem.eventStartText || eventItem.startTimeText).split(" ");
    const endParts = (eventItem.eventEndText || eventItem.endTimeText).split(" ");

    const defaults: EventFormData = {
      title: eventItem.title, // 사용자가 쓴 「(1/2)」를 지우던 줄을 뺌: 화면은 제목에 표시를 붙이지 않는다(#2534)
      description: eventItem.description || "",
      startDate: startParts[0],
      startTime: startParts[1] || "09:00",
      endDate: endParts[0],
      endTime: endParts[1] || "10:00",
      isAllDay: eventItem.eventIsAllday ?? eventItem.isAllday,
      scope: eventItem.scope || "personal",
      // 이 날짜만 고치면 반복 없는 일정 한 건이 된다.
      recurrenceType: applyTo === "this" ? "none" : eventItem.recurrenceType || "none",
      recurrenceEndDate: eventItem.recurrenceEndDate || "",
      color: eventItem.color || "#4285f4",
      calendarId: eventItem.calendarId,
      daysOfWeek: eventItem.recurrenceDays || [],
      reminder: eventItem.reminder,
      scheduleStart: eventItem.scheduleStart,
      notifySchool: eventItem.notifySchool,
    };

    const eventId = eventItem.recurrenceParentId || eventItem.eventId;
    setEditingEventId(eventId);
    setEditingOccurrence(
      applyTo && eventItem.occurrenceStart
        ? { applyTo, occurrence: eventItem.occurrenceStart }
        : undefined
    );
    setEventFormMode("edit");
    setEventFormDefaults(defaults);
    setIsEventFormPopupActive(true);
  };

  const handleEventDelete = async (eventId: string, occurrence?: string) => {
    try {
      await CalendarEventAPI.DCalendarEvent({
        params: { _id: eventId },
        ...(occurrence ? { query: { occurrence } } : {}),
      });
      setIsEventPopupActive(false);
      updateCalendar(dateItem, mode, true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleClickCreate = (date: string, time?: string) => {
    const endHour = time
      ? String(parseInt(time.split(":")[0]) + 1).padStart(2, "0") + ":00"
      : "10:00";

    setEventFormMode("create");
    setEditingEventId(undefined);
    setEditingOccurrence(undefined);
    setEventFormDefaults({
      title: "",
      description: "",
      startDate: date,
      startTime: time || "09:00",
      endDate: date,
      endTime: endHour,
      isAllDay: !time,
      scope: "personal",
      recurrenceType: "none",
      recurrenceEndDate: "",
      color: "#4285f4",
    });
    setIsEventFormPopupActive(true);
  };

  /** 그날이 든 기간을 보인다. 자료를 읽은 뒤에 넘긴다. */
  const showDay = (day: DateItem) => {
    showCalendar();
    focusRef.current = day;
    const target = periodStart(day, mode);
    updateCalendar(target, mode).then(() => {
      setIsMounted(false);
      setTimeout(() => {
        setIsMounted(true);
        if (focusRef.current === day) setDateItem(target);
      }, 50);
    });
  };

  const onClickNavHandler = (cmd: "left" | "right" | "center") => {
    setIsMounted(false);
    showDay(cmd === "center" ? today : shiftPeriod(currentDateRef.current, mode, cmd === "left" ? -1 : 1));
  };

  /** 일·주·월을 바꾼다. 보던 때를 지키고, 그 기간의 자료가 없으면 읽는다. */
  const changeMode = (next: Mode) => {
    showCalendar();
    if (next === mode) return;
    const day = anchorDay(focusRef.current, mode, today);
    focusRef.current = day;
    const target = periodStart(day, next);
    saveViewMode(next);
    setMode(next);
    setDateItem(target);
    updateCalendar(target, next);
  };

  // 표시/숨김이 바뀌면 이미 읽은 일정을 다시 거른다(읽은 것이 없으면 다시 읽는다).
  const reapplyVisibilityRef = useRef<() => void>(() => {});
  reapplyVisibilityRef.current = () => {
    if (rawEventsRef.current.length > 0 && cachedRangeRef.current) {
      setCalendar(
        buildCalendarFromEvents(
          rawEventsRef.current,
          cachedRangeRef.current.start,
          cachedRangeRef.current.end
        )
      );
    } else {
      updateCalendar(currentDateRef.current, currentModeRef.current, true);
    }
  };
  const applyHiddenCalendars = (hidden: string[] | null) =>
    syncHiddenCalendars(hidden, (keys) =>
      CalendarSettingAPI.UCalendarSettings({ data: { hiddenCalendars: keys } })
    );

  useEffect(() => {
    rawEventsRef.current = [];
    cachedRangeRef.current = null;
    updateCalendar(currentDateRef.current, currentModeRef.current, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 학교나 학기가 바뀔 때만
  }, [scope]);

  useEffect(() => {
    // Load calendar settings from backend
    CalendarSettingAPI.RCalendarSettings()
      .then((settings) => {
        const newSettings = {
          visibleDays: settings.visibleDays,
          referenceTime: settings.referenceTime,
          categoryColors: (settings.categoryColors ?? {}) as Record<string, string>,
        };
        setCalendarSettings(newSettings);
        saveCalendarSettings(newSettings);
        if (applyHiddenCalendars(settings.hiddenCalendars)) reapplyVisibilityRef.current();
      })
      .catch(() => {});

    return () => {};
  }, []);

  // Alter가 확인 카드로 일정을 넣거나 고치거나 지우면 보고 있는 범위를 다시 읽는다(이슈 #703).
  // 학교가 늦게 정해질 수 있어 매 렌더의 updateCalendar를 ref로 잡아 둔다.
  const alterRefreshRef = useRef<() => void>(() => {});
  alterRefreshRef.current = () => {
    updateCalendar(currentDateRef.current, currentModeRef.current, true);
  };
  useEffect(
    () => onAlterRefresh("calendar", () => alterRefreshRef.current()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // Alter가 확인 카드로 주간 표시 요일 등을 바꾸면 서버 설정을 다시 읽는다.
  useEffect(
    () =>
      onAlterRefresh("calendarSettings", () => {
        CalendarSettingAPI.RCalendarSettings()
          .then((settings) => {
            const newSettings = {
              visibleDays: settings.visibleDays,
              referenceTime: settings.referenceTime,
              categoryColors: (settings.categoryColors ?? {}) as Record<string, string>,
            };
            setCalendarSettings(newSettings);
            saveCalendarSettings(newSettings);
            // Alter가 보일 캘린더 종류를 바꾸면 그 값으로 다시 거른다(#770).
            if (applyHiddenCalendars(settings.hiddenCalendars)) reapplyVisibilityRef.current();
          })
          .catch(() => {});
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  // The panel always looks at today and the next two weeks, whatever date
  // the grid shows; it refreshes whenever the grid is rebuilt.
  useEffect(() => {
    if (!agendaVisible) return;
    let cancelled = false;
    const from = dayStartInstant(todayKey());
    const to = dayStartAfter(from, 15);
    CalendarEventAPI.RCalendarEvents({
      query: {
        startDate: from.toISOString(),
        endDate: to.toISOString(),
        ...(currentSchool ? { school: currentSchool._id } : {}),
      },
    })
      .then(({ calendarEvents }) => {
        if (!cancelled) {
          setAgenda(buildAgenda(filterEventsByVisibility(calendarEvents)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agendaVisible, calendar, currentSchool?._id]);

  const headerLabels = getHeaderLabels(dateItem, mode, currentRegistration, currentSeason);

  return (
    <>
      <div
        ref={layoutRef}
        className={agendaVisible ? (isNarrow ? style.agendaInPlace : style.agendaLayout) : ""}
      >
        <div
          className={style.calender_container}
          style={{ maxWidth: mode === "month" ? "100%" : "100%" }}
        >
          <div className={style.calender}>
            <div className={style.top}>
              <div className={style.header}>
                <div className={style.title}>{headerLabels.title}</div>
                {headerLabels.subTitle && (
                  <div className={style.subTitle}>{headerLabels.subTitle}</div>
                )}
              </div>
              <div className={style.controls}>
                {!props.readOnly && (
                  <button
                    type="button"
                    className={`${style.svgBtn} ${style.addBtn}`}
                    onClick={() => {
                      setEventFormMode("create");
                      setEditingEventId(undefined);
                      setEditingOccurrence(undefined);
                      setEventFormDefaults(undefined);
                      setIsEventFormPopupActive(true);
                    }}
                    title={i18n.t("common:cal.addEventTitle")}
                    aria-label={i18n.t("common:cal.addEvent")}
                  >
                    <Svg type="plus" width="20px" height="20px" />
                    <span className={style.modernOnly}>{i18n.t("common:cal.addEvent")}</span>
                  </button>
                )}
                <div className={style.btn}>
                  <button type="button" className={style.subBtn} aria-label={i18n.t("common:cal.prev")} onClick={() => onClickNavHandler("left")}>
                    <Svg type={"chevronLeft"} />
                  </button>
                  <button type="button" className={style.subBtn} onClick={() => onClickNavHandler("center")}>
                    {i18n.t("common:cal.today")}
                  </button>
                  <button type="button" className={style.subBtn} aria-label={i18n.t("common:cal.next")} onClick={() => onClickNavHandler("right")}>
                    <Svg type={"chevronRight"} />
                  </button>
                </div>
                {isModernStyle ? (
                  <div className={style.segmented} role="group" aria-label={i18n.t("common:cal.viewAria")}>
                    {modeOptions().map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        className={mode === option.value ? style.active : ""}
                        aria-pressed={mode === option.value}
                        onClick={() => changeMode(option.value)}
                      >
                        {option.text}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className={style.selector}>
                    <Select
                      ariaLabel={i18n.t("common:cal.viewAria")}
                      options={modeOptions()}
                      onChange={changeMode}
                      defaultSelectedValue={mode}
                    />
                  </div>
                )}
                <button
                  type="button"
                  className={style.svgBtn}
                  aria-label={i18n.t("common:cal.refresh")}
                  onClick={() => updateCalendar(dateItem, mode, true)}
                >
                  <Svg type="refresh" width="20px" height="20px" />
                </button>
                <button
                  type="button"
                  className={style.svgBtn}
                  aria-label={i18n.t("common:cal.set.title")}
                  onClick={() => setIsSettingPopupActive(true)}
                >
                  <Svg type="gear" width="20px" height="20px" />
                </button>
                {showAgenda && (
                  <button
                    type="button"
                    className={`${style.svgBtn} ${style.agendaToggle}`}
                    onClick={toggleAgenda}
                    aria-pressed={isAgendaOpen}
                    title={
                      isAgendaOpen
                        ? i18n.t("common:cal.panelClose")
                        : i18n.t("common:cal.panelOpen")
                    }
                  >
                    <Svg type="splitView" width="20px" height="20px" />
                    <span>{i18n.t("common:cal.panel")}</span>
                    {unreadCount > 0 && (
                      <span
                        className={style.agendaToggleBadge}
                        aria-label={i18n.t(unreadCount === 1 ? "common:cal.unreadAriaOne" : "common:cal.unreadAriaMany", { n: unreadCount })}
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                )}
              </div>
            </div>
            <div className={style.viewer_container}>
              {!isLoading && calendar ? (
                <Viewer
                  mode={mode}
                  calendar={calendar!}
                  dateItem={dateItem}
                  isMounted={isMounted}
                  setEvent={setEvent}
                  setIsEventPopupActive={setIsEventPopupActive}
                  onClickCreate={props.readOnly ? undefined : handleClickCreate}
                  customCategoryColors={calendarSettings.categoryColors}
                  referenceTime={calendarSettings.referenceTime}
                  visibleDays={calendarSettings.visibleDays}
                />
              ) : (
                <Loading height={"calc(100vh - 200px)"} />
              )}
            </div>
          </div>
        </div>
        {agendaVisible && agenda && (
          <AgendaPanel agenda={agenda} onSelectDate={(date: Date) => showDay(new DateItem({ date }))} />
        )}
      </div>
      {isEventPopupActive && event && (
        <EventPopup
          setPopupActive={setIsEventPopupActive}
          event={event}
          onDelete={props.readOnly ? undefined : handleEventDelete}
          onEdit={props.readOnly ? undefined : handleEventEdit}
          readOnly={props.readOnly}
          customCategoryColors={calendarSettings.categoryColors}
        />
      )}
      {isSettingPopupActive && (
        <SettingPopup
          setPopupActive={setIsSettingPopupActive}
          onVisibilityChange={() => reapplyVisibilityRef.current()}
          onSettingsChange={(newSettings) => {
            setCalendarSettings(newSettings);
            saveCalendarSettings(newSettings);
            // Rebuild calendar if colors changed (to re-render with new colors)
            if (rawEventsRef.current.length > 0 && cachedRangeRef.current) {
              const cal = buildCalendarFromEvents(
                rawEventsRef.current,
                cachedRangeRef.current.start,
                cachedRangeRef.current.end
              );
              setCalendar(cal);
            }
          }}
          calendarSettings={calendarSettings}
          userId={props.userId}
        />
      )}
      {isEventFormPopupActive && (
        <EventFormPopup
          setPopupActive={(active: boolean) => {
            setIsEventFormPopupActive(active);
            if (!active) {
              setEditingEventId(undefined);
              setEditingOccurrence(undefined);
              setEventFormDefaults(undefined);
            }
          }}
          onSave={handleEventFormSave}
          mode={eventFormMode}
          occurrenceScope={eventFormMode === "edit" ? editingOccurrence?.applyTo : undefined}
          defaultValues={eventFormDefaults}
          seasonPeriodEnd={currentSeason?.period?.end}
        />
      )}
    </>
  );
};

export default Calender;
