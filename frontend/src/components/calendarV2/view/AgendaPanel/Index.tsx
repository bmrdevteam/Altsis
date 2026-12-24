import i18n from "i18n";
import {
  Agenda,
  agendaTimeLabel,
  dayOfMonth,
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
      aria-label={i18n.t("common:cal.agenda.aria")}
    >
      <section className={style.today}>
        <div className={style.todayDate}>{i18n.t("common:cal.agenda.today", { date: todayLabel() })}</div>
        <div className={style.todayCount}>
          {agenda.todayCount > 0 ? i18n.t(agenda.todayCount === 1 ? "common:cal.agenda.countOne" : "common:cal.agenda.countMany", { n: agenda.todayCount }) : i18n.t("common:cal.agenda.none")}
        </div>
        <div className={style.todaySub}>
          {i18n.t("common:cal.agenda.weekLeft", { n: agenda.remainingThisWeek })}
        </div>
      </section>

      <AgendaNotifications />
      <AgendaReminders onSelectDate={onSelectDate} />

      <section className={style.card}>
        <h2 className={style.cardTitle}>{i18n.t("common:cal.agenda.upcoming")}</h2>
        {agenda.upcoming.length === 0 ? (
          <div className={style.empty}>{i18n.t("common:cal.agenda.noUpcoming")}</div>
        ) : (
          <ul className={style.list}>
            {agenda.upcoming.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  className={style.item}
                  onClick={() => onSelectDate?.(item.start)}
                  title={i18n.t("common:cal.goDate")}
                >
                  <span className={style.date}>
                    <span className={style.weekday}>
                      {weekdayLabel(item.start)}
                    </span>
                    <span className={style.day}>{dayOfMonth(item.start)}</span>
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
