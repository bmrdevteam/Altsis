/**
 * 선생님 예약 실행. 학생은 만들 수 없다.
 */

import { messageFromResponseOrError } from "hooks/_message";
import { shownRoutineSummary } from "./routineSkipSummary";
import i18n from "i18n";
import { countKey } from "i18n/countKey";
import { routineRunTools } from "utils/alterToolLabel";
import { weekdayLabel } from "i18n/format";
import { DEFAULT_TIME_ZONE, schoolTimeZone } from "i18n/schoolTime";
import { useEffect, useState } from "react";
import style from "style/pages/settings/settings.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import RoutineEventFilters from "./RoutineEventFilters";
import {
  TAlterSchedule,
  TAlterScheduleInput,
  TAlterScheduleLimits,
  TAlterScheduleRun,
  TAlterScheduleSpec,
} from "types/alterSchedules";
import {
  alterScheduleStatusLabel,
  describeAlterRoutine,
  wallTimeInZone,
} from "utils/alterScheduleLabel";
import useDraftSwitch from "hooks/useDraftSwitch";
import FormCardHead from "./FormCardHead";

/** 서버가 상한을 보내지 않던 예전 응답용 기본값 */
const DEFAULT_LIMITS: TAlterScheduleLimits = {
  perUser: 10,
  eventRoutines: 5,
  routineRunsPerDay: 12,
  userEventRunsPerDay: 24,
};

type ScheduleSpec = TAlterScheduleSpec;
type Routine = TAlterSchedule;

const EVENT_OPTIONS = [
  { value: "approval_requested" },
  { value: "form_submitted" },
  { value: "form_posted" },
  { value: "calendar_created" },
  { value: "dm_received" },
] as const;

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 0].map((value) => ({ value }));

const emptyForm = () => ({
  title: "",
  prompt: "",
  kind: "weekly" as ScheduleSpec["kind"],
  time: "08:00",
  weekdays: [1] as number[],
  onceAt: "",
  timezone: schoolTimeZone(),
  trigger: "time" as "time" | "event",
  eventTypes: [] as string[],
  debounceMs: 15 * 60 * 1000,
  dmOptIn: false,
  boardIds: [] as string[],
  formIds: [] as string[],
  senderIds: [] as string[],
  calendarScope: "",
});

const errorMessage = messageFromResponseOrError;

const RoutineSettings = () => {
  const { currentSeason, currentRegistration, currentSchool } = useAuth();
  const { AlterScheduleAPI } = useAPIv2();
  const seasonId = currentSeason?._id || "";
  const isStudent = currentRegistration?.role === "student";
  const [rows, setRows] = useState<Routine[]>([]);
  const [limits, setLimits] = useState<TAlterScheduleLimits>(DEFAULT_LIMITS);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const eventsOn = currentSchool?.academyFeatures?.alterEventTriggersEnabled === true;
  // 학원에서 예약 실행을 켜야 만들고 실행할 수 있다. 목록 보기와 삭제는 된다.
  const schedulesOn = currentSchool?.academyFeatures?.alterSchedulesEnabled === true;

  const load = async () => {
    if (!seasonId) return;
    const data = await AlterScheduleAPI.RAlterSchedules({ query: { season: seasonId } });
    setRows(data.schedules || []);
    if (data.limits) setLimits(data.limits);
  };

  useEffect(() => {
    if (!seasonId) return;
    let cancelled = false;
    AlterScheduleAPI.RAlterSchedules({ query: { season: seasonId } })
      .then((data) => {
        if (cancelled) return;
        setRows(data.schedules || []);
        if (data.limits) setLimits(data.limits);
      })
      .catch((err) => {
        if (!cancelled) setError(errorMessage(err, i18n.t("settings:routine.loadFailed")));
      });
    return () => {
      cancelled = true;
    };
    // database 함수는 렌더마다 새로 만들어지므로 학기·역할만 본다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudent, seasonId]);

  const draft = useDraftSwitch(form); // 쓰던 예약을 묻지 않고 버리지 않는다(#2649)
  const openForm = (next: typeof form, id: string | null) => (setForm(next), setEditing(id), draft.settle(next));
  const scheduleBody = (): TAlterScheduleInput => {
    const schedule: ScheduleSpec = { kind: form.kind };
    if (form.kind === "once") schedule.onceAt = form.onceAt; // 벽시계 그대로, 서버가 시간대로 바꾼다(#2649)
    else {
      schedule.time = form.time;
      if (form.kind === "weekly") schedule.weekdays = form.weekdays;
    }
    if (form.trigger === "event") {
      return {
        season: seasonId,
        title: form.title.trim(),
        prompt: form.prompt.trim(),
        timezone: form.timezone.trim() || schoolTimeZone(),
        trigger: "event",
        event: {
          types: form.eventTypes,
          debounceMs: form.debounceMs,
          dmOptIn: form.dmOptIn,
          filters: {
            boardIds: form.boardIds,
            formIds: form.formIds,
            senderUserIds: form.senderIds,
            calendarScope: form.calendarScope,
          },
        },
      };
    }
    return {
      season: seasonId,
      title: form.title.trim(),
      prompt: form.prompt.trim(),
      timezone: form.timezone.trim() || schoolTimeZone(),
      trigger: "time",
      schedule,
    };
  };

  const save = async () => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      if (editing) {
        await AlterScheduleAPI.UAlterSchedule({ params: { id: editing }, data: scheduleBody() });
        setNotice(rows.find((row) => row._id === editing)?.enabled === false ? i18n.t("settings:routine.updatedOff") : i18n.t("settings:routine.updated")); // #2649
      } else {
        await AlterScheduleAPI.CAlterSchedule({ data: scheduleBody() });
        setNotice(i18n.t("settings:routine.saved"));
      }
      openForm(emptyForm(), null);
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:act.saveFailed")));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (row: Routine) => {
    setError("");
    setNotice("");
    try {
      await AlterScheduleAPI.UAlterSchedule({ params: { id: row._id }, data: { enabled: !row.enabled } });
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:routine.toggleFailed")));
    }
  };

  const remove = async (row: Routine) => {
    if (!window.confirm(i18n.t("settings:routine.confirmDelete", { name: row.title }))) return;
    setError("");
    setNotice("");
    try {
      await AlterScheduleAPI.DAlterSchedule({ params: { id: row._id } });
      if (editing === row._id) openForm(emptyForm(), null);
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:routine.deleteFailed")));
    }
  };

  const runNow = async (row: Routine) => {
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await AlterScheduleAPI.CAlterScheduleRun({ params: { id: row._id }, data: { season: seasonId } });
      setNotice(i18n.t("settings:routine.ran"));
      await load();
    } catch (err) {
      setError(errorMessage(err, i18n.t("settings:routine.runFailed")));
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (row: Routine) => {
    if (!draft.canReplace()) return;
    openForm({
      title: row.title,
      prompt: row.prompt,
      kind: row.schedule?.kind || "weekly",
      time: row.schedule?.time || "08:00",
      weekdays: row.schedule?.weekdays?.length ? row.schedule.weekdays : [1],
      onceAt: wallTimeInZone(row.schedule?.onceAt, row.timezone || DEFAULT_TIME_ZONE),
      timezone: row.timezone || DEFAULT_TIME_ZONE,
      trigger: row.trigger === "event" ? "event" : "time",
      eventTypes: row.event?.types || [],
      debounceMs: row.event?.debounceMs || 15 * 60 * 1000,
      dmOptIn: row.event?.dmOptIn === true,
      boardIds: row.event?.filters?.boardIds || [],
      formIds: row.event?.filters?.formIds || [],
      senderIds: row.event?.filters?.senderUserIds || [],
      calendarScope: row.event?.filters?.calendarScope || "",
    }, row._id);
  };

  if (!seasonId) {
    return (
      <div className={style.settings_container}>
        <p className={style.alter_empty}>{i18n.t("settings:routine.pickSeason")}</p>
      </div>
    );
  }

  const canManage = !isStudent;
  const recentRuns = (row: Routine) => (row.runs || []).slice(-3);
  /** 실행에 쓴 도구. 한국어 화면은 서버가 붙인 이름(예: 내 할 일), 다른 언어는 도구 id로 찾은 이름. */
  const toolsOf = (run: TAlterScheduleRun) => routineRunTools(run);

  return (
    <div className={style.settings_container}>
      {canManage ? (
        <p className={style.alter_intro}>
          {i18n.t("settings:routine.intro", { perUser: limits.perUser, eventRoutines: limits.eventRoutines, routineRuns: limits.routineRunsPerDay, userRuns: limits.userEventRunsPerDay })}
        </p>
      ) : rows.length > 0 ? (
        <p className={style.alter_intro}>
          {i18n.t("settings:routine.introStudent")}
        </p>
      ) : null}
      {error ? (
        <p className={style.routine_error} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={style.routine_notice} role="status">
          {notice}
        </p>
      ) : null}
      {isStudent && rows.length === 0 ? (
        <p className={style.alter_empty}>
          {i18n.t("settings:routine.teachersOnly")}
        </p>
      ) : null}

      {canManage ? (
      <div className={style.routine_card}>
        <FormCardHead title={editing ? i18n.t("settings:routine.editTitle") : i18n.t("settings:routine.newTitle")}>
          <button
            type="button"
            className={style.btn_primary}
            onClick={() => void save()}
            disabled={busy || !schedulesOn || !form.title.trim() || !form.prompt.trim() || (rows.length >= limits.perUser && !editing)}
          >
            {i18n.t("settings:act.save")}
          </button>
          {editing ? (
            <button
              type="button"
              onClick={() => openForm(emptyForm(), null)}
            >
              {i18n.t("settings:act.cancel")}
            </button>
          ) : null}
        </FormCardHead>
        <label className={style.routine_label}>
          {i18n.t("settings:routine.name")}
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder={i18n.t("settings:routine.namePlaceholder")}
          />
        </label>
        <label className={style.routine_label}>
          {i18n.t("settings:routine.prompt")}
          <textarea
            value={form.prompt}
            onChange={(e) => setForm({ ...form, prompt: e.target.value })}
            placeholder={i18n.t("settings:routine.promptPlaceholder")}
            rows={3}
          />
        </label>
        <label className={style.routine_label}>
          {i18n.t("settings:routine.trigger")}
          <select
            value={form.trigger}
            onChange={(e) =>
              setForm({
                ...form,
                trigger: e.target.value as "time" | "event",
              })
            }
          >
            <option value="time">{i18n.t("settings:routine.triggerTime")}</option>
            <option value="event">{i18n.t("settings:routine.triggerEvent")}</option>
          </select>
        </label>
        {!schedulesOn ? (
          <p className={style.alter_note} role="status">
            {i18n.t("settings:routine.off")}
          </p>
        ) : null}
        {form.trigger === "event" && !eventsOn ? (
          <p className={style.alter_note} role="note">
            {i18n.t("settings:routine.eventsOff")}
          </p>
        ) : null}
        {form.trigger === "event" ? (
          <>
            <div className={style.weekday_row}>
              {EVENT_OPTIONS.map((option) => (
                <label key={option.value}>
                  <input
                    type="checkbox"
                    checked={form.eventTypes.includes(option.value)}
                    onChange={() => {
                      const has = form.eventTypes.includes(option.value);
                      setForm({
                        ...form,
                        eventTypes: has
                          ? form.eventTypes.filter((value) => value !== option.value)
                          : [...form.eventTypes, option.value],
                      });
                    }}
                  />
                  {i18n.t(`settings:routine.event.${option.value}` as const)}
                </label>
              ))}
            </div>
            <label className={style.routine_label}>
              {i18n.t("settings:routine.debounce")}
              <select
                value={String(form.debounceMs)}
                onChange={(e) => setForm({ ...form, debounceMs: Number(e.target.value) })}
              >
                <option value={String(5 * 60 * 1000)}>{i18n.t("settings:routine.minutes", { n: 5 })}</option>
                <option value={String(15 * 60 * 1000)}>{i18n.t("settings:routine.minutes", { n: 15 })}</option>
                <option value={String(60 * 60 * 1000)}>{i18n.t("settings:routine.minutes", { n: 60 })}</option>
              </select>
            </label>
            {form.eventTypes.includes("calendar_created") ? (
              <p className={style.routine_help}>
                {i18n.t("settings:routine.calendarHelp")}
              </p>
            ) : null}
            {form.eventTypes.includes("dm_received") ? (
              <>
                <p className={style.routine_help}>
                  {i18n.t("settings:routine.dmHelp")}
                </p>
                <label className={style.routine_label}>
                  <input
                    type="checkbox"
                    checked={form.dmOptIn}
                    onChange={(e) => setForm({ ...form, dmOptIn: e.target.checked })}
                  />
                  {i18n.t("settings:routine.dmConsent")}
                </label>
              </>
            ) : null}
            <RoutineEventFilters
              seasonId={seasonId}
              schoolId={String(currentSchool?.school || "")}
              types={form.eventTypes}
              value={{
                boardIds: form.boardIds,
                formIds: form.formIds,
                senderIds: form.senderIds,
              }}
              onChange={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
            />
          </>
        ) : null}
        {form.trigger === "time" ? (
        <>
        <label className={style.routine_label}>
          {i18n.t("settings:routine.repeat")}
          <select
            value={form.kind}
            onChange={(e) =>
              setForm({
                ...form,
                kind: e.target.value as ScheduleSpec["kind"],
              })
            }
          >
            <option value="weekly">{i18n.t("settings:routine.weekly")}</option>
            <option value="daily">{i18n.t("settings:routine.daily")}</option>
            <option value="once">{i18n.t("settings:routine.once")}</option>
          </select>
        </label>
        {form.kind === "once" ? (
          <label className={style.routine_label}>
            {i18n.t("settings:routine.triggerTime")}
            <input
              type="datetime-local"
              value={form.onceAt}
              onChange={(e) => setForm({ ...form, onceAt: e.target.value })}
            />
          </label>
        ) : (
          <label className={style.routine_label}>
            {i18n.t("settings:routine.triggerTime")}
            <input
              type="time"
              value={form.time}
              onChange={(e) => setForm({ ...form, time: e.target.value })}
            />
          </label>
        )}
        {form.kind === "weekly" ? (
          <div className={style.weekday_row}>
            {WEEKDAYS.map((day) => (
              <label key={day.value}>
                <input
                  type="checkbox"
                  checked={form.weekdays.includes(day.value)}
                  onChange={() => {
                    const has = form.weekdays.includes(day.value);
                    const weekdays = has
                      ? form.weekdays.filter((value) => value !== day.value)
                      : [...form.weekdays, day.value];
                    setForm({ ...form, weekdays });
                  }}
                />
                {weekdayLabel(day.value)}
              </label>
            ))}
          </div>
        ) : null}
        <label className={style.routine_label}>
          {i18n.t("settings:routine.timezone")}
          <input
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
          />
        </label>
        </>
        ) : null}
      </div>
      ) : null}

      {rows.length > 0 ? (
        <div className={style.alter_list_head}>
          <span className={style.alter_list_title}>{i18n.t("settings:routine.mine")}</span>
          <span className={style.alter_count}>
            {rows.length}/{limits.perUser}
          </span>
        </div>
      ) : null}
      {rows.map((row) => (
        <div
          key={row._id}
          className={`${style.routine_card} ${style.alter_item} ${
            row.enabled ? "" : style.alter_item_off
          } ${editing === row._id ? style.alter_item_editing : ""}`}
        >
          <div className={style.alter_item_head}>
            <strong className={style.alter_item_title}>{row.title}</strong>
            <span
              className={`${style.alter_badge} ${
                row.enabled ? style.alter_badge_on : style.alter_badge_off
              }`}
            >
              {row.enabled ? i18n.t("settings:routine.on") : i18n.t("settings:routine.offBadge")}
            </span>
          </div>
          <p className={style.alter_meta}>{describeAlterRoutine(row)}</p>
          <p className={style.alter_quote}>{row.prompt}</p>
          <p className={style.alter_meta}>
            {i18n.t("settings:routine.lastRun", { status: alterScheduleStatusLabel(row.lastStatus) })}
            {row.lastResultSummary ? ` — ${shownRoutineSummary(row.lastResultSummary)}` : ""}
          </p>
          {recentRuns(row).length ? (
            <ul className={style.alter_runs} aria-label={i18n.t("settings:routine.recentAria", { name: row.title })}>
              {recentRuns(row).map((run, index) => (
                <li key={`${row._id}-run-${index}`}>
                  {alterScheduleStatusLabel(run.status)}
                  {toolsOf(run).length ? ` · ${toolsOf(run).join(", ")}` : ""}
                  {run.eventCount ? i18n.t(countKey("settings:routine.eventCount", run.eventCount), { n: run.eventCount }) : ""}
                  {run.summary ? ` — ${run.summary}` : ""}
                </li>
              ))}
            </ul>
          ) : null}
          <div className={style.routine_actions}>
            {canManage ? (
              <button type="button" onClick={() => startEdit(row)}>
                {i18n.t("settings:routine.edit")}
              </button>
            ) : null}
            <button type="button" onClick={() => void toggle(row)}>
              {row.enabled ? i18n.t("settings:routine.turnOff") : i18n.t("settings:routine.turnOn")}
            </button>
            {canManage ? (
              <button type="button" onClick={() => void runNow(row)} disabled={busy || !schedulesOn}>
                {i18n.t("settings:routine.runNow")}
              </button>
            ) : null}
            <button type="button" className={style.btn_danger} onClick={() => void remove(row)}>
              {i18n.t("settings:routine.delete")}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default RoutineSettings;
