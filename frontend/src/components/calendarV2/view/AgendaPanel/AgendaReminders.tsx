import { useEffect, useRef, useState } from "react";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import Svg from "assets/svg/Svg";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { TEventReminder, TReminder, TUpcomingReminder } from "types/reminder";
import { formatEventTime } from "utils/notificationFormat";
import {
  emitRemindersChanged,
  onRemindersChanged,
} from "utils/notificationEvents";
import style from "./style.module.scss";

const EVENT_SOURCE = "agendaPanel";
/** 이만큼 남으면 시간을 강조한다 */
const SOON_MS = 30 * 60 * 1000;
/** 처음에 보여 줄 리마인더 수 */
const PREVIEW_COUNT = 3;

const dateInputValue = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(date.getDate()).padStart(2, "0")}`;

/** 오늘은 시각만, 내일은 "내일", 그 뒤는 월/일을 붙인다 */
const reminderTimeLabel = (raw: string) => {
  const date = new Date(raw);
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const time = formatEventTime(date);
  if (date.toDateString() === today.toDateString()) return time;
  if (date.toDateString() === tomorrow.toDateString()) return `내일 ${time}`;
  return `${date.getMonth() + 1}/${date.getDate()} ${time}`;
};

type Props = {
  onSelectDate?: (date: Date) => void;
};

/** 일정 패널: 24시간 안의 리마인더 (체크로 완료, 바로 추가) */
const AgendaReminders = ({ onSelectDate }: Props) => {
  const { currentUser } = useAuth();
  const { ReminderAPI } = useAPIv2();
  const navigate = useAppNavigate();
  const [items, setItems] = useState<TUpcomingReminder[]>([]);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const loadRef = useRef(async () => {});
  loadRef.current = async () => {
    try {
      const { reminders } = await ReminderAPI.RUpcomingReminders();
      setItems((reminders ?? []) as TUpcomingReminder[]);
    } catch {
      // 종 메뉴가 같은 목록을 불러오며 오류를 알리므로 여기서는 조용히 둔다
    }
  };

  useEffect(() => {
    if (!currentUser?._id) return;
    loadRef.current();
    const offAlter = onAlterRefresh("reminders", () => loadRef.current());
    const offOthers = onRemindersChanged(EVENT_SOURCE, () => loadRef.current());
    return () => {
      offAlter();
      offOthers();
    };
  }, [currentUser?._id]);

  const complete = async (id: string) => {
    try {
      await ReminderAPI.UCompleteReminder({ params: { _id: id } });
      setItems((prev) =>
        prev.filter(
          (r) => !(r.type === "standalone" && (r.data as TReminder)._id === id)
        )
      );
      emitRemindersChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const closeForm = () => {
    setIsFormOpen(false);
    setTitle("");
    setDate("");
    setTime("");
  };

  const save = async () => {
    if (isSaving || !title.trim() || !date || !time) return;
    setIsSaving(true);
    try {
      await ReminderAPI.CReminder({
        data: {
          title: title.trim(),
          memo: "",
          reminderTime: new Date(`${date}T${time}:00`).toISOString(),
        },
      });
      closeForm();
      await loadRef.current();
      emitRemindersChanged(EVENT_SOURCE);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setIsSaving(false);
    }
  };

  const now = Date.now();
  const visible = showAll ? items : items.slice(0, PREVIEW_COUNT);
  const hiddenCount = items.length - visible.length;

  return (
    <section className={style.card} aria-label="리마인더">
      <div className={style.cardHead}>
        <h2 className={style.cardTitle}>리마인더</h2>
        <button
          type="button"
          className={style.cardAction}
          onClick={() => navigate("/notifications")}
        >
          전체
        </button>
      </div>
      {items.length === 0 ? (
        <div className={style.empty}>
          24시간 안에 다가오는 리마인더가 없어요
        </div>
      ) : (
        <ul className={style.list}>
          {visible.map((reminder) => {
            const soon =
              new Date(reminder.reminderTime).getTime() - now <= SOON_MS;
            const timeLabel = (
              <span
                className={`${style.reminderWhen} ${
                  soon ? style.reminderSoon : ""
                }`}
              >
                {reminderTimeLabel(reminder.reminderTime)}
              </span>
            );
            if (reminder.type === "standalone") {
              const data = reminder.data as TReminder;
              return (
                <li key={`r-${data._id}`} className={style.reminderRow}>
                  <button
                    type="button"
                    className={style.reminderCheck}
                    onClick={() => complete(data._id)}
                    title="완료"
                    aria-label={`${data.title} 완료`}
                  >
                    <Svg type="check" width="12px" height="12px" />
                  </button>
                  <span className={style.body}>
                    <span className={style.noteTitle}>{data.title}</span>
                    {data.memo && (
                      <span className={style.notePreview}>{data.memo}</span>
                    )}
                  </span>
                  {timeLabel}
                </li>
              );
            }
            const data = reminder.data as TEventReminder;
            return (
              <li key={`e-${data._id}-${reminder.reminderTime}`}>
                <button
                  type="button"
                  className={`${style.reminderRow} ${style.reminderRowButton}`}
                  onClick={() => onSelectDate?.(new Date(data.eventStart))}
                  title="이 날짜로 이동"
                >
                  <span
                    className={style.reminderEventDot}
                    style={{ backgroundColor: data.color }}
                  />
                  <span className={style.body}>
                    <span className={style.noteTitle}>
                      {data.title}
                      <span className={style.reminderTag}>
                        일정 {data.minutesBefore}분 전
                      </span>
                    </span>
                    <span className={style.time}>
                      {formatEventTime(data.eventStart)} 시작
                      {data.isRecurring && " · 반복"}
                    </span>
                  </span>
                  {timeLabel}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {(hiddenCount > 0 || (showAll && items.length > PREVIEW_COUNT)) && (
        <button
          type="button"
          className={style.moreBtn}
          onClick={() => setShowAll((v) => !v)}
        >
          {hiddenCount > 0 ? `리마인더 ${hiddenCount}개 더 보기` : "접기"}
        </button>
      )}
      {isFormOpen ? (
        <form
          className={style.reminderForm}
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <input
            className={style.reminderInput}
            type="text"
            placeholder="무엇을 알려 드릴까요?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            autoFocus
          />
          <div className={style.reminderFormRow}>
            <input
              className={style.reminderInput}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-label="날짜"
            />
            <input
              className={style.reminderInput}
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="시각"
            />
          </div>
          <div className={style.reminderFormActions}>
            <button
              type="button"
              className={style.reminderBtn}
              onClick={closeForm}
            >
              취소
            </button>
            <button
              type="submit"
              className={`${style.reminderBtn} ${style.reminderBtnPrimary}`}
              disabled={isSaving || !title.trim() || !date || !time}
            >
              {isSaving ? "저장 중…" : "저장"}
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          className={style.addBtn}
          onClick={() => {
            setDate(dateInputValue(new Date()));
            setIsFormOpen(true);
          }}
        >
          <Svg type="plus" width="14px" height="14px" />
          리마인더 추가
        </button>
      )}
    </section>
  );
};

export default AgendaReminders;
