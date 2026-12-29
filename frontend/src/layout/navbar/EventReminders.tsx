/** 종의 「메모」 탭 위쪽: 24시간 안에 울릴 일정 알림(「일정 10분 전」). 일정에 딸린 것이라 메모지가 아니다. */
import i18n from "i18n";
import { useCallback, useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import { TEventReminder, TUpcomingReminder } from "types/reminder";
import { onRemindersChanged } from "utils/notificationEvents";
import { formatEventTime } from "utils/notificationFormat";
import style from "./navbar.module.scss";

const EventReminders = ({ onOpen }: { onOpen: () => void }) => {
  const { ReminderAPI } = useAPIv2();
  const [events, setEvents] = useState<TEventReminder[]>([]);

  const load = useCallback(async () => {
    try {
      const { reminders } = await ReminderAPI.RUpcomingReminders();
      const upcoming = (reminders ?? []) as TUpcomingReminder[];
      setEvents(upcoming.filter(({ type }) => type === "event").map(({ data }) => data as TEventReminder));
    } catch (error) {
      console.warn("EVENT_REMINDERS", error);
    }
    // useAPIv2는 그릴 때마다 새 객체를 준다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
    return onRemindersChanged("eventReminders", () => void load());
  }, [load]);

  return (
    <>
      {events.map((event) => (
        <button key={`${event._id}:${event.reminderTime}`} type="button" className={style.eventReminder} onClick={onOpen}>
          <span className={style.eventDot} style={event.color ? { backgroundColor: event.color } : undefined} />
          <span className={style.eventTitle}>{event.title}</span>
          <span className={style.eventWhen}>
            {formatEventTime(event.eventStart)} · {i18n.t("common:note.eventBefore", { n: event.minutesBefore })}
          </span>
        </button>
      ))}
    </>
  );
};

export default EventReminders;
