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
  if (diffMs <= -60000) return `${dateTimeText(d)} 지남`;
  if (diffMs <= 0) return "지금";

  const diffMin = Math.floor(diffMs / 60000);
  const diffHour = Math.floor(diffMs / 3600000);

  if (diffMin < 1) return "1분 이내";
  if (diffMin < 60) return `${diffMin}분 후`;
  if (diffHour < 24) {
    const remainMin = diffMin % 60;
    if (remainMin === 0) return `${diffHour}시간 후`;
    return `${diffHour}시간 ${remainMin}분 후`;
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
  const ampm = hour < 12 ? "오전" : "오후";
  const h12 = hour % 12 || 12;
  return `${ampm} ${h12}:${minute}`;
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
    if (!window.confirm("리마인더를 삭제할까요?")) return;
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
        <h3 className={style.title}>리마인더</h3>
        <button className={style.addBtn} style={{ marginLeft: "auto", marginRight: 8 }} onClick={() => setView(showAll ? "soon" : "all")}>
          {showAll ? "24시간 이내만" : "전체 보기"}
        </button>
        <button className={style.addBtn} style={{ marginRight: 8 }} onClick={() => setView(showDone ? "soon" : "done")}>
          {showDone ? "완료 닫기" : "완료한 것"}
        </button>
        {!isReminderFormOpen && (
          <button
            className={style.addBtn}
            onClick={() => {
              setReminderDate(todayStr);
              setIsReminderFormOpen(true);
            }}
          >
            + 새 리마인더
          </button>
        )}
      </div>

      {isReminderFormOpen && (
        <div className={style.form}>
          <input
            className={style.input}
            type="text"
            placeholder="제목"
            value={reminderTitle}
            onChange={(e) => setReminderTitle(e.target.value)}
          />
          <textarea
            className={style.textarea}
            placeholder="메모 (선택)"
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
              취소
            </button>
            <button
              className={`${style.btn} ${style.btnPrimary}`}
              onClick={handleCreateReminder}
              disabled={
                isCreatingReminder || !reminderTitle.trim() || !reminderTime
              }
            >
              {isCreatingReminder ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
      )}

      <div className={style.list}>
        {upcomingReminders.length === 0 && (
          <div className={style.empty}>{showDone ? "완료한 리마인더가 없습니다" : showAll ? "끝내지 않은 리마인더가 없습니다" : "24시간 이내 리마인더가 없습니다"}</div>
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
                      ? new Date(data.reminderTime).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })
                      : formatTimeUntil(data.reminderTime)}
                  </div>
                </div>
                <div className={style.itemActions}>
                  {showDone ? (
                    <button
                      type="button"
                      onClick={(e) => handleReopenReminder(e, data._id)}
                      title="완료 되돌리기"
                      className={style.addBtn}
                    >
                      되돌리기
                    </button>
                  ) : (
                    <div
                      onClick={(e) => handleCompleteReminder(e, data._id)}
                      title="완료"
                      className={style.actionBtn}
                    >
                      <Svg type="check" width="16px" height="16px" />
                    </div>
                  )}
                  <div
                    onClick={(e) => handleDeleteReminder(e, data._id)}
                    title="삭제"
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
                    {formatEventTime(data.eventStart)} 시작
                    {data.isRecurring && " (반복)"}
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
