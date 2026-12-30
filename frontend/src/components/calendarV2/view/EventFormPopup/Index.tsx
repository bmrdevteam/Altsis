import i18n from "i18n";
import { weekdayLabel } from "i18n/format";
import { useEffect, useState } from "react";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Textarea from "components/textarea/Textarea";
import Button from "components/button/Button";
import Select from "components/select/Select";
import ColorPicker from "components/colorPicker/ColorPicker";
import style from "./style.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { canManageSchoolCalendar } from "components/calendarV2/calendarAuth";
import { moveStart, endAfterStartTimeMove, endsBeforeStart } from "./eventFormDates";
import { textWeekday, todayKey } from "../../calendarTime";

type Props = {
  setPopupActive: (active: boolean) => void;
  onSave: (data: EventFormData) => void;
  defaultValues?: EventFormData;
  mode?: "create" | "edit";
  seasonPeriodEnd?: string;
  /** 반복 일정에서 고른 범위(#762). "this"면 그 날짜만이라 반복 칸을 숨긴다. */
  occurrenceScope?: "this" | "series";
};

export type EventFormData = {
  title: string;
  description: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  isAllDay: boolean;
  scope: "school" | "personal";
  recurrenceType: "none" | "daily" | "weekly" | "monthly";
  recurrenceEndDate: string;
  color: string;
  calendarId?: string;
  daysOfWeek?: number[];
  reminder?: {
    enabled: boolean;
    minutesBefore?: number;
    useDefault?: boolean;
  };
  /** 일정 시작 알림 (기본 OFF) */
  scheduleStart?: {
    enabled: boolean;
  };
  /** 학교 전체 알림 (학교 캘린더만, 기본 OFF) */
  notifySchool?: boolean;
};


const Index = (props: Props) => {
  const { currentUser, currentSchool } = useAuth();
  const { UserCalendarAPI, NotificationAPI } = useAPIv2();
  const canManageSchool = canManageSchoolCalendar(
    currentUser,
    currentSchool?._id
  );
  /** 학교 관리 「알림」에서 학교 일정을 끈 학교 */
  const schoolEventOff = currentSchool?.notificationEvents?.schoolEvent === false;

  const todayStr = todayKey();

  const [title, setTitle] = useState(props.defaultValues?.title ?? "");
  const [description, setDescription] = useState(
    props.defaultValues?.description ?? ""
  );
  const [startDate, setStartDate] = useState(
    props.defaultValues?.startDate ?? todayStr
  );
  const [startTime, setStartTime] = useState(
    props.defaultValues?.startTime ?? "09:00"
  );
  const [endDate, setEndDate] = useState(
    props.defaultValues?.endDate ?? todayStr
  );
  const [endTime, setEndTime] = useState(
    props.defaultValues?.endTime ?? "10:00"
  );
  const [isAllDay, setIsAllDay] = useState(
    props.defaultValues?.isAllDay ?? false
  );
  const [scope, setScope] = useState<"school" | "personal">(
    props.defaultValues?.scope ?? "personal"
  );
  const [recurrenceType, setRecurrenceType] = useState<
    "none" | "daily" | "weekly" | "monthly"
  >(props.defaultValues?.recurrenceType ?? "none");
  const [recurrenceEndDate, setRecurrenceEndDate] = useState(
    props.defaultValues?.recurrenceEndDate ?? ""
  );
  const [color, setColor] = useState(
    props.defaultValues?.color ?? "#4285f4"
  );
  const [calendarId, setCalendarId] = useState(
    props.defaultValues?.calendarId ?? ""
  );
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>(
    props.defaultValues?.daysOfWeek ?? []
  );

  // 리마인더 상태
  const [reminderEnabled, setReminderEnabled] = useState(
    props.defaultValues?.reminder?.enabled ?? false
  );
  const [reminderMinutesBefore, setReminderMinutesBefore] = useState<
    number | "default"
  >(
    props.defaultValues?.reminder?.useDefault !== false
      ? "default"
      : props.defaultValues?.reminder?.minutesBefore ?? 15
  );
  const [defaultReminderMinutes, setDefaultReminderMinutes] = useState(15);
  const [scheduleStartEnabled, setScheduleStartEnabled] = useState(
    props.defaultValues?.scheduleStart?.enabled ?? false
  );
  const [notifySchool, setNotifySchool] = useState(
    props.defaultValues?.notifySchool ?? false
  );

  const [userCalendars, setUserCalendars] = useState<any[]>([]);
  const [isCalendarGone, setIsCalendarGone] = useState(false);

  useEffect(() => {
    UserCalendarAPI.RUserCalendars({
      query: { school: currentSchool?._id },
    })
      .then(({ userCalendars }) => {
        setUserCalendars(userCalendars);
        const saved = props.defaultValues?.calendarId;
        setIsCalendarGone(!!saved && !userCalendars.some((c: any) => c._id === saved));
      })
      .catch(() => {});

    // 기본 리마인더 설정 로드
    NotificationAPI.RNotificationSettings()
      .then(({ settings }) => {
        if (settings.eventReminderDefault) {
          setDefaultReminderMinutes(settings.eventReminderDefault);
        }
      })
      .catch(() => {});
  }, []);

  // Auto-select start date's day when switching to weekly with no days selected
  useEffect(() => {
    if (recurrenceType === "weekly" && daysOfWeek.length === 0) {
      const dayOfWeek = textWeekday(startDate);
      setDaysOfWeek([dayOfWeek]);
    }
  }, [recurrenceType]);

  // Sync endDate with startDate for daily recurrence
  useEffect(() => {
    if (recurrenceType === "daily") {
      setEndDate(startDate);
    }
  }, [recurrenceType, startDate]);

  // Default recurrence end date to semester end (only if it's after start date)
  useEffect(() => {
    if (recurrenceType !== "none" && !recurrenceEndDate && props.seasonPeriodEnd) {
      if (props.seasonPeriodEnd >= startDate) {
        setRecurrenceEndDate(props.seasonPeriodEnd);
      }
    }
  }, [recurrenceType]);

  const calendarOptions = () => {
    const options: { text: string; value: string }[] = [
      { text: i18n.t("common:cal.source.personalCalendar"), value: "__personal" },
    ];
    if (canManageSchool) {
      options.push({ text: i18n.t("common:cal.source.schoolCalendar"), value: "__school" });
    }
    const schoolCalendars = canManageSchool
      ? userCalendars.filter((c) => c.scope === "school")
      : [];
    const personalCalendars = userCalendars.filter(
      (c) => c.scope === "personal"
    );
    for (const cal of schoolCalendars) {
      options.push({ text: i18n.t("common:cal.form.schoolCal", { name: cal.name }), value: cal._id });
    }
    for (const cal of personalCalendars) {
      options.push({ text: cal.name, value: cal._id });
    }
    // 지운 「본인만 보기」 캘린더에 있던 일정: 다른 캘린더로 옮기기 전에는 본인만 본다
    if (isCalendarGone && props.defaultValues?.calendarId) {
      options.push({ text: i18n.t("common:cal.set.onlyMe"), value: props.defaultValues.calendarId });
    }
    return options;
  };

  const selectedCalendar = calendarId || (scope === "school" ? "__school" : "__personal");

  const handleCalendarChange = (val: string) => {
    if (val === "__personal") {
      setScope("personal");
      setCalendarId("");
      setNotifySchool(false);
    } else if (val === "__school") {
      setScope("school");
      setCalendarId("");
    } else {
      const cal = userCalendars.find((c) => c._id === val);
      if (cal) {
        setScope(cal.scope);
        setCalendarId(cal._id);
        setColor(cal.color);
        if (cal.scope !== "school") {
          setNotifySchool(false);
        }
      }
    }
  };

  const isRecurrenceEndDateInvalid =
    recurrenceType !== "none" &&
    !!recurrenceEndDate &&
    recurrenceEndDate < startDate;

  // 시작 날짜 칸은 하나, 옮기면 종료도 같은 날수만큼(#2533 #2538)
  const moveStartDate = moveStart(startDate, setStartDate, setEndDate);
  const moveStartTime = (next: string) => { const end = endAfterStartTimeMove({ startDate, startTime, endDate, endTime }, next); if (recurrenceType === "none") setEndDate(end.date); setEndTime(end.time); setStartTime(next); };
  const isEndBeforeStart = recurrenceType === "none" && endsBeforeStart({ startDate, startTime, endDate, endTime, isAllDay });
  const handleSave = () => {
    if (!title.trim()) return;
    if (isEndBeforeStart) return;
    if (recurrenceType === "weekly" && daysOfWeek.length === 0) return;
    if (isRecurrenceEndDateInvalid) return;

    let effectiveStartDate = startDate;
    let effectiveEndDate = endDate;

    if (recurrenceType === "weekly") {
      effectiveEndDate = effectiveStartDate;
    } else if (recurrenceType === "daily") {
      effectiveEndDate = effectiveStartDate;
    }

    props.onSave({
      title,
      description,
      startDate: effectiveStartDate,
      startTime,
      endDate: effectiveEndDate,
      endTime,
      isAllDay,
      scope,
      recurrenceType,
      recurrenceEndDate,
      color,
      calendarId: calendarId || undefined,
      daysOfWeek: recurrenceType === "weekly" ? daysOfWeek : undefined,
      reminder: reminderEnabled
        ? {
            enabled: true,
            minutesBefore:
              reminderMinutesBefore === "default"
                ? undefined
                : reminderMinutesBefore,
            useDefault: reminderMinutesBefore === "default",
          }
        : { enabled: false },
      scheduleStart: { enabled: !isAllDay && scheduleStartEnabled },
      notifySchool: scope === "school" && notifySchool,
    });
  };

  return (
    <Popup
      setState={props.setPopupActive}
      style={{
        width: "480px",
        display: "flex",
        flexDirection: "column",
      }}
      closeBtn
      contentScroll
      title={
        props.mode !== "edit"
          ? i18n.t("common:cal.addEvent")
          : props.occurrenceScope === "this"
          ? i18n.t("common:cal.form.editThis")
          : props.occurrenceScope === "series"
          ? i18n.t("common:cal.form.editSeries")
          : i18n.t("common:cal.form.edit")
      }
      footer={
        <div className={style.footer}>
          <Button
            type="ghost"
            onClick={() => props.setPopupActive(false)}
          >
            {i18n.t("common:cal.cancel")}
          </Button>
          <Button
            type="ghost"
            onClick={handleSave}
            disabled={
              !title.trim() ||
              (recurrenceType === "weekly" && daysOfWeek.length === 0) ||
              isRecurrenceEndDateInvalid || isEndBeforeStart
            }
          >
            {props.mode === "edit" ? i18n.t("common:cal.edit") : i18n.t("common:cal.save")}
          </Button>
        </div>
      }
    >
      <div className={style.content}>
        <div className={style.row}>
          <Input
            label={i18n.t("common:cal.form.title")}
            type="text"
            required
            defaultValue={title}
            onChange={(e: any) => setTitle(e.target.value)}
            placeholder={i18n.t("common:cal.form.titlePlaceholder")}
          />
        </div>

        <div className={style.rowInline}>
          <div style={{ flex: 1 }}>
            <Select
              label={i18n.t("common:cal.form.calendar")}
              options={calendarOptions()}
              selectedValue={selectedCalendar}
              onChange={(e: any) => handleCalendarChange(e)}
            />
          </div>
          <ColorPicker value={color} onChange={setColor} />
          <label className={style.checkbox}>
            <input
              type="checkbox"
              checked={isAllDay}
              onChange={(e) => setIsAllDay(e.target.checked)}
            />
            {i18n.t("common:cal.allDay")}
          </label>
        </div>

        {props.occurrenceScope === "this" ? (
          <div className={style.row} style={{ fontSize: "13px", color: "#666" }}>
            {i18n.t("common:cal.form.thisOnlyNote")}
          </div>
        ) : (
        <div className={style.row}>
          <Select
            label={i18n.t("common:cal.form.repeat")}
            options={[
              { text: i18n.t("common:cal.form.repeatNone"), value: "none" },
              { text: i18n.t("common:cal.form.daily"), value: "daily" },
              { text: i18n.t("common:cal.form.weekly"), value: "weekly" },
              { text: i18n.t("common:cal.form.monthly"), value: "monthly" },
            ]}
            defaultSelectedValue={recurrenceType}
            onChange={(e: any) => setRecurrenceType(e)}
          />
        </div>
        )}

        {recurrenceType === "weekly" ? (
          <div className={style.dateGroup}>
            <div className={style.dateRow}>
              <span className={style.dateLabel}>{i18n.t("common:cal.form.weekday")}</span>
              <div className={style.dayOfWeekSelector}>
                {[0, 1, 2, 3, 4, 5, 6].map(weekdayLabel).map((dayLabel, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`${style.dayChip} ${
                        daysOfWeek.includes(idx) ? style.dayChipSelected : ""
                      }`}
                      onClick={() =>
                        setDaysOfWeek((prev) =>
                          prev.includes(idx)
                            ? prev.filter((d) => d !== idx)
                            : [...prev, idx].sort()
                        )
                      }
                    >
                      {dayLabel}
                    </button>
                  )
                )}
              </div>
            </div>
            {!isAllDay && (
              <>
                <div className={style.dateRow}>
                  <span className={style.dateLabel}>{i18n.t("common:cal.form.start")}</span>
                  <Input
                    type="time"
                    value={startTime}
                    onChange={(e: any) => moveStartTime(e.target.value)}
                  />
                </div>
                <div className={style.dateRow}>
                  <span className={style.dateLabel}>{i18n.t("common:cal.form.end")}</span>
                  <Input
                    type="time"
                    value={endTime}
                    onChange={(e: any) => setEndTime(e.target.value)}
                  />
                </div>
              </>
            )}
          </div>
        ) : recurrenceType === "daily" ? (
          <div className={style.dateGroup}>
            <div className={style.dateRow}>
              <span className={style.dateLabel}>{i18n.t("common:cal.form.start")}</span>
              <Input
                type="date"
                value={startDate}
                onChange={(e: any) => moveStartDate(e.target.value)}
              />
              {!isAllDay && (
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e: any) => moveStartTime(e.target.value)}
                />
              )}
            </div>
            <div className={style.dateRow}>
              <span className={style.dateLabel}>{i18n.t("common:cal.form.end")}</span>
              <Input
                type="date"
                value={endDate}
                onChange={() => {}}
                disabled
              />
              {!isAllDay && (
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e: any) => setEndTime(e.target.value)}
                />
              )}
            </div>
          </div>
        ) : (
          <div className={style.dateGroup}>
            <div className={style.dateRow}>
              <span className={style.dateLabel}>{i18n.t("common:cal.form.start")}</span>
              <Input
                type="date"
                value={startDate}
                onChange={(e: any) => moveStartDate(e.target.value)}
              />
              {!isAllDay && (
                <Input
                  type="time"
                  value={startTime}
                  onChange={(e: any) => moveStartTime(e.target.value)}
                />
              )}
            </div>
            <div className={style.dateRow}>
              <span className={style.dateLabel}>{i18n.t("common:cal.form.end")}</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e: any) => setEndDate(e.target.value)}
              />
              {!isAllDay && (
                <Input
                  type="time"
                  value={endTime}
                  onChange={(e: any) => setEndTime(e.target.value)}
                />
              )}
            </div>
          </div>
        )}

        {recurrenceType !== "none" && (
          <>
            {recurrenceType === "weekly" && (
              <div className={style.row}>
                <Input label={i18n.t("common:cal.form.repeatStart")} type="date" value={startDate} onChange={(e: any) => moveStartDate(e.target.value)} />
              </div>
            )}
            <div className={style.row}>
              <Input
                label={i18n.t("common:cal.form.repeatEnd")}
                type="date"
                value={recurrenceEndDate}
                onChange={(e: any) => setRecurrenceEndDate(e.target.value)}
              />
            </div>
          </>
        )}

        {!isAllDay && (
          <>
            <div className={style.rowInline}>
              <label className={style.checkbox}>
                <input
                  type="checkbox"
                  checked={scheduleStartEnabled}
                  onChange={(e) => setScheduleStartEnabled(e.target.checked)}
                />
                {i18n.t("common:cal.form.startAlert")}
              </label>
            </div>
            <div className={style.rowInline}>
              <label className={style.checkbox}>
                <input
                  type="checkbox"
                  checked={reminderEnabled}
                  onChange={(e) => setReminderEnabled(e.target.checked)}
                />
                {i18n.t("common:cal.form.reminder")}
              </label>
              {reminderEnabled && (
                <div style={{ flex: 1 }}>
                  <Select
                    options={[
                      {
                        text: i18n.t("common:cal.form.defaultReminder", { n: defaultReminderMinutes }),
                        value: "default",
                      },
                      { text: i18n.t("common:cal.form.before15"), value: "15" },
                      { text: i18n.t("common:cal.form.before30"), value: "30" },
                      { text: i18n.t("common:cal.form.before60"), value: "60" },
                      { text: i18n.t("common:cal.form.before1440"), value: "1440" },
                    ]}
                    defaultSelectedValue={String(reminderMinutesBefore)}
                    onChange={(e: any) => {
                      setReminderMinutesBefore(
                        e === "default" ? "default" : Number(e)
                      );
                    }}
                  />
                </div>
              )}
            </div>
            {scope === "school" && (
              <div className={style.row}>
                <label className={style.checkbox}>
                  <input
                    type="checkbox"
                    checked={notifySchool && !schoolEventOff}
                    disabled={schoolEventOff}
                    onChange={(e) => setNotifySchool(e.target.checked)}
                  />
                  {i18n.t("common:cal.form.schoolWide")}
                </label>
                <div
                  style={{ fontSize: 12, color: "var(--accent-3)", marginTop: 4, lineHeight: 1.4 }}
                >
                  {schoolEventOff
                    ? i18n.t("common:cal.form.schoolOff")
                    : i18n.t("common:cal.form.schoolWideNote")}
                </div>
              </div>
            )}
          </>
        )}

        <div className={style.row}>
          <Textarea
            label={i18n.t("common:cal.form.desc")}
            rows={2}
            defaultValue={description}
            onChange={(e: any) => setDescription(e.target.value)}
            placeholder={i18n.t("common:cal.form.descPlaceholder")}
          />
        </div>
      </div>
    </Popup>
  );
};

export default Index;
