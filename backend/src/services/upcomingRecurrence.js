// 반복 일정 회차 계산(리마인더 24시간 창). controllers/reminders.js에서 책임을 나눠 옮김(#1224).

/**
 * 반복 일정의 인스턴스 생성 (24시간 이내)
 */
export function getUpcomingRecurringInstances(event, windowStart, windowEnd) {
  const instances = [];
  const eventStart = new Date(event.start);
  const eventEnd = new Date(event.end);
  const duration = eventEnd.getTime() - eventStart.getTime();

  const recurrenceEnd = event.recurrence?.endDate
    ? new Date(event.recurrence.endDate)
    : null;

  if (recurrenceEnd && recurrenceEnd < windowStart) {
    return instances;
  }

  const recurrenceType = event.recurrence?.type;
  if (!recurrenceType || recurrenceType === "none") {
    return instances;
  }

  const eventHour = eventStart.getHours();
  const eventMinute = eventStart.getMinutes();

  if (recurrenceType === "weekly") {
    const eventDays =
      event.recurrence?.days?.length > 0
        ? event.recurrence.days
        : [eventStart.getDay()];

    // Check each day in the 24h window
    const checkDate = new Date(windowStart);
    checkDate.setHours(0, 0, 0, 0);
    const endCheck = new Date(windowEnd);
    endCheck.setDate(endCheck.getDate() + 1);
    endCheck.setHours(0, 0, 0, 0);

    while (checkDate < endCheck) {
      const currentDay = checkDate.getDay();
      for (const eventDay of eventDays) {
        if (currentDay !== eventDay) continue;

        const instanceDate = new Date(checkDate);
        instanceDate.setHours(eventHour, eventMinute, 0, 0);

        if (
          instanceDate >= eventStart &&
          (!recurrenceEnd || instanceDate <= recurrenceEnd)
        ) {
          instances.push({
            _id: event._id,
            title: event.title,
            start: instanceDate,
            end: new Date(instanceDate.getTime() + duration),
            color: event.color,
            isRecurring: true,
          });
        }
      }
      checkDate.setDate(checkDate.getDate() + 1);
    }
  } else if (recurrenceType === "daily") {
    const checkDate = new Date(windowStart);
    checkDate.setHours(0, 0, 0, 0);
    const endCheck = new Date(windowEnd);
    endCheck.setDate(endCheck.getDate() + 1);
    endCheck.setHours(0, 0, 0, 0);

    while (checkDate < endCheck) {
      const instanceDate = new Date(checkDate);
      instanceDate.setHours(eventHour, eventMinute, 0, 0);

      if (
        instanceDate >= eventStart &&
        (!recurrenceEnd || instanceDate <= recurrenceEnd)
      ) {
        instances.push({
          _id: event._id,
          title: event.title,
          start: instanceDate,
          end: new Date(instanceDate.getTime() + duration),
          color: event.color,
          isRecurring: true,
        });
      }
      checkDate.setDate(checkDate.getDate() + 1);
    }
  } else if (recurrenceType === "monthly") {
    const eventDate = eventStart.getDate();
    const checkDate = new Date(windowStart);
    checkDate.setDate(eventDate);
    checkDate.setHours(eventHour, eventMinute, 0, 0);

    // Check this month and next month
    for (let i = 0; i < 2; i++) {
      if (
        checkDate >= eventStart &&
        (!recurrenceEnd || checkDate <= recurrenceEnd)
      ) {
        instances.push({
          _id: event._id,
          title: event.title,
          start: new Date(checkDate),
          end: new Date(checkDate.getTime() + duration),
          color: event.color,
          isRecurring: true,
        });
      }
      checkDate.setMonth(checkDate.getMonth() + 1);
    }
  }

  return instances;
}
