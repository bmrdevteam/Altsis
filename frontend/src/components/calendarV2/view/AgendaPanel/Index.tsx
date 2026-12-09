import {
  Agenda,
  agendaTimeLabel,
  todayLabel,
  weekdayLabel,
} from "../../calendarAgenda";
import AgendaNotifications from "./AgendaNotifications";
import AgendaReminders from "./AgendaReminders";
import style from "./style.module.scss";

type Props = {
  agenda: Agenda;
  onSelectDate?: (date: Date) => void;
};

/** Side panel of the schedule page in the new design style:
 * today, unread notifications, reminders, then upcoming events. */
const AgendaPanel = ({ agenda, onSelectDate }: Props) => {
  return (
    <aside
      className={style.panel}
      aria-label="오늘, 알림, 리마인더와 다가오는 일정"
    >
      <section className={style.today}>
        <div className={style.todayDate}>오늘 · {todayLabel()}</div>
        <div className={style.todayCount}>
          {agenda.todayCount > 0 ? `일정 ${agenda.todayCount}개` : "일정 없음"}
        </div>
        <div className={style.todaySub}>
          이번 주 남은 일정 {agenda.remainingThisWeek}개
        </div>
      </section>

      <AgendaNotifications />
      <AgendaReminders onSelectDate={onSelectDate} />

      <section className={style.card}>
        <h2 className={style.cardTitle}>다가오는 일정</h2>
        {agenda.upcoming.length === 0 ? (
          <div className={style.empty}>다가오는 일정이 없어요</div>
        ) : (
          <ul className={style.list}>
            {agenda.upcoming.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className={style.item}
                  onClick={() => onSelectDate?.(item.start)}
                  title="이 날짜로 이동"
                >
                  <span className={style.date}>
                    <span className={style.weekday}>
                      {weekdayLabel(item.start)}
                    </span>
                    <span className={style.day}>{item.start.getDate()}</span>
                  </span>
                  <span className={style.body}>
                    <span className={style.title}>
                      <span
                        className={style.dot}
                        style={{ backgroundColor: item.color }}
                      />
                      {item.title}
                    </span>
                    <span className={style.time}>{agendaTimeLabel(item)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
};

export default AgendaPanel;
