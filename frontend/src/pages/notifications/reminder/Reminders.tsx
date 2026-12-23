import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TUpcomingReminder, TReminder, TEventReminder } from "types/reminder";
import Svg from "assets/svg/Svg";
import style from "./reminders.module.scss";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

function formatTimeUntil(date: Date | string): string {
  const now = new Date();
  const d = new Date(date);
  const diffMs = d.getTime() - now.getTime();

  // 지난 것은 언제였는지 적는다(#2537): 모두 「지금」이라 지난 것과 곧 올 것을 가릴 수 없었다.
  if (diffMs <= -60000) return i18n.t("pages:notifications.passed", { time: dateTimeText(d) });
  if (diffMs <= 0) return i18n.t("pages:notifications.now");

  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return i18n.t("pages:notifications.within1m");
  if (diffMin < 60) return i18n.t("pages:notifications.inMin", { n: diffMin });
  if (diffHour < 24) {
    const remainMin = diffMin % 60;
    if (remainMin === 0) return i18n.t("pages:notifications.inHour", { h: diffHour });
    return i18n.t("pages:notifications.inHourMin", { h: diffHour, m: remainMin });
  }

  return dateTimeText(d);
}

function dateTimeText(d: Date): string {
  return `${d.getMonth() + 1}/${d.getDate()} ${formatEventTime(d)}`;
}

function formatEventTime(date: Date | string): string {
  const d = new Date(date);
  const hour = d.getHours();
  const minute = String(d.getMinutes()).padStart(2, "0");
  const time = `${hour % 12 || 12}:${minute}`;
  return hour < 12 ? i18n.t("pages:notifications.timeAm", { time }) : i18n.t("pages:notifications.timePm", { time });
}

const Reminders = () => {
  const { currentUser } = useAuth();
  const { ReminderAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const [upcomingReminders, setUpcomingReminders] = useState<
    TUpcomingReminder[]
  >([]);
  const [isReminderFormOpen, setIsReminderFormOpen] = useState(false);
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderMemo, setReminderMemo] = useState("");
  const [reminderDate, setReminderDate] = useState("");
  const [reminderTime, setReminderTime] = useState("");
  const [isCreatingReminder, setIsCreatingReminder] = useState(false);
  // 24시간 밖 리마인더도 보고 지울 수 있게(#1224). 일정 기반 리마인더는 늘 24시간 안만 보인다.
  // done: 완료한 리마인더를 되돌리거나 지울 수 있게(#1224 13라운드).
  const [view, setView] = useState<"soon" | "all" | "done">("soon");
  const showAll = view === "all";
  const showDone = view === "done";

  const loadReminders = async () => {
    try {
      const { reminders } = await ReminderAPI.RUpcomingReminders({ all: showAll, done: showDone });
      setUpcomingReminders((reminders ?? []) as TUpcomingReminder[]);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (!currentUser?._id) return;
    loadReminders();
    // Alter가 확인 카드로 리마인더를 만들거나 고치거나 지우면(refresh "reminders") 다시 읽는다.
    return onAlterRefresh("reminders", () => void loadReminders());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?._id, view]);

  const handleCompleteReminder = async (
    e: React.MouseEvent,
    reminderId: string
  ) => {
    e.stopPropagation();
    try {
      await ReminderAPI.UCompleteReminder({ params: { _id: reminderId } });
      setUpcomingReminders((prev) =>
        prev.filter(
          (r) =>
            !(
              r.type === "standalone" &&
              (r.data as TReminder)._id === reminderId
            )
        )
      );
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleReopenReminder = async (
    e: React.MouseEvent,
    reminderId: string
  ) => {
    e.stopPropagation();
    try {
      await ReminderAPI.UReopenReminder({ params: { _id: reminderId } });
      setUpcomingReminders((prev) =>
        prev.filter(
          (r) =>
            !(
              r.type === "standalone" &&
              (r.data as TReminder)._id === reminderId
            )
        )
      );
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleDeleteReminder = async (
    e: React.MouseEvent,
    reminderId: string
  ) => {
    e.stopPropagation();
    if (!window.confirm(i18n.t("pages:notifications.deleteConfirm"))) return;
    try {
      await ReminderAPI.DReminder({ params: { _id: reminderId } });
      setUpcomingReminders((prev) =>
        prev.filter(
          (r) =>
            !(
              r.type === "standalone" &&
              (r.data as TReminder)._id === reminderId
            )
        )
      );
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const handleCreateReminder = async () => {
    if (
      isCreatingReminder ||
      !reminderTitle.trim() ||
      !reminderDate ||
      !reminderTime
    ) {
      return;
    }

    setIsCreatingReminder(true);
    const at = new Date(`${reminderDate}T${reminderTime}:00`);
    try {
      await ReminderAPI.CReminder({
        data: {
          title: reminderTitle,
          memo: reminderMemo,
          reminderTime: at.toISOString(),
        },
      });
      setReminderTitle("");
      setReminderMemo("");
      setReminderDate("");
      setReminderTime("");
      setIsReminderFormOpen(false);
      // 24시간 밖에 만들었으면 그것이 보이는 「전체 보기」로 옮긴다(#2537): 저장됐는지 알 수 없었다.
      if (view === "soon" && at.getTime() - Date.now() > 24 * 60 * 60 * 1000) setView("all");
      else loadReminders();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsCreatingReminder(false);
    }
  };

  const todayStr = (() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
      2,
      "0"
    )}-${String(today.getDate()).padStart(2, "0")}`;
  })();

  return (
    <div className={style.container}>
      <div className={style.header}>
        <h3 className={style.title}>{i18n.t("pages:notifications.title")}</h3>
        <button className={style.addBtn} style={{ marginLeft: "auto", marginRight: 8 }} onClick={() => setView(showAll ? "soon" : "all")}>
          {showAll ? i18n.t("pages:notifications.soonOnly") : i18n.t("pages:notifications.showAll")}
        </button>
        <button className={style.addBtn} style={{ marginRight: 8 }} onClick={() => setView(showDone ? "soon" : "done")}>
          {showDone ? i18n.t("pages:notifications.closeDone") : i18n.t("pages:notifications.showDone")}
        </button>
        {!isReminderFormOpen && (
          <button
            className={style.addBtn}
            onClick={() => {
              setReminderDate(todayStr);
              setIsReminderFormOpen(true);
            }}
          >
            {i18n.t("pages:notifications.add")}
          </button>
        )}
      </div>

      {isReminderFormOpen && (
        <div className={style.form}>
          <input
            className={style.input}
            type="text"
            placeholder={i18n.t("pages:notifications.titlePlaceholder")}
            value={reminderTitle}
            onChange={(e) => setReminderTitle(e.target.value)}
          />
          <textarea
            className={style.textarea}
            placeholder={i18n.t("pages:notifications.memoPlaceholder")}
            rows={2}
            value={reminderMemo}
            onChange={(e) => setReminderMemo(e.target.value)}
          />
          <div className={style.dateTime}>
            <input
              className={style.input}
              type="date"
              value={reminderDate || todayStr}
              onChange={(e) => setReminderDate(e.target.value)}
            />
            <input
              className={style.input}
              type="time"
              value={reminderTime}
              onChange={(e) => setReminderTime(e.target.value)}
            />
          </div>
          <div className={style.formActions}>
            <button
              className={style.btn}
              onClick={() => {
                setIsReminderFormOpen(false);
                setReminderTitle("");
                setReminderMemo("");
                setReminderDate("");
                setReminderTime("");
              }}
            >
              {i18n.t("pages:notifications.cancel")}
            </button>
            <button
              className={`${style.btn} ${style.btnPrimary}`}
              onClick={handleCreateReminder}
              disabled={
                isCreatingReminder || !reminderTitle.trim() || !reminderTime
              }
            >
              {isCreatingReminder ? i18n.t("pages:notifications.saving") : i18n.t("pages:notifications.save")}
            </button>
          </div>
        </div>
      )}

      <div className={style.list}>
        {upcomingReminders.length === 0 && (
          <div className={style.empty}>{showDone ? i18n.t("pages:notifications.emptyDone") : showAll ? i18n.t("pages:notifications.emptyAll") : i18n.t("pages:notifications.emptySoon")}</div>
        )}
        {upcomingReminders.map((reminder, idx) => {
          if (reminder.type === "standalone") {
            const data = reminder.data as TReminder;
            return (
              <div key={`reminder-standalone-${idx}`} className={style.item}>
                <div className={style.itemContent}>
                  <div className={style.itemTitle}>{data.title}</div>
                  {data.memo && (
                    <div className={style.itemMemo}>{data.memo}</div>
                  )}
                  <div className={style.itemTime}>
                    {showDone
                      ? new Date(data.reminderTime).toLocaleString(intlLocale(), { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
                      : formatTimeUntil(data.reminderTime)}
                  </div>
                </div>
                <div className={style.itemActions}>
                  {showDone ? (
                    <button
                      type="button"
                      onClick={(e) => handleReopenReminder(e, data._id)}
                      title={i18n.t("pages:notifications.undoDone")}
                      className={style.addBtn}
                    >
                      {i18n.t("pages:notifications.undo")}
                    </button>
                  ) : (
                    <div
                      onClick={(e) => handleCompleteReminder(e, data._id)}
                      title={i18n.t("pages:notifications.done")}
                      className={style.actionBtn}
                    >
                      <Svg type="check" width="16px" height="16px" />
                    </div>
                  )}
                  <div
                    onClick={(e) => handleDeleteReminder(e, data._id)}
                    title={i18n.t("pages:notifications.delete")}
                    className={style.actionBtn}
                  >
                    <Svg type="x" width="16px" height="16px" />
                  </div>
                </div>
              </div>
            );
          } else {
            const data = reminder.data as TEventReminder;
            return (
              <div
                key={`reminder-event-${idx}`}
                className={style.item}
                onClick={() => navigate("/")}
              >
                <div className={style.itemContent}>
                  <div className={style.itemTitle}>
                    {data.color && (
                      <span
                        className={style.colorDot}
                        style={{ backgroundColor: data.color }}
                      />
                    )}
                    {data.title}
                  </div>
                  <div className={style.itemMemo}>
                    {i18n.t("pages:notifications.startsAt", { time: formatEventTime(data.eventStart) })}
                    {data.isRecurring && i18n.t("pages:notifications.recurring")}
                  </div>
                  <div className={style.itemTime}>
                    {formatTimeUntil(data.reminderTime)}
                  </div>
                </div>
              </div>
            );
          }
        })}
      </div>
    </div>
  );
};

export default Reminders;
