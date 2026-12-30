import { useEffect, useState } from "react";
import useAPIv2 from "hooks/useAPIv2";
import i18n from "i18n";

type Props = {
  schoolId?: string;
  canManageSchool: boolean;
  /** 고치는 일정이 지금 있는 캘린더 */
  savedCalendarId?: string;
};

/** 일정 창의 캘린더 고르기: 고를 수 있는 캘린더를 불러와 선택 칸의 항목으로 만든다 */
const useCalendarChoices = ({ schoolId, canManageSchool, savedCalendarId }: Props) => {
  const { UserCalendarAPI } = useAPIv2();
  const [userCalendars, setUserCalendars] = useState<any[]>([]);
  const [isCalendarGone, setIsCalendarGone] = useState(false);

  useEffect(() => {
    UserCalendarAPI.RUserCalendars({ query: { school: schoolId } })
      .then(({ userCalendars }) => {
        setUserCalendars(userCalendars);
        setIsCalendarGone(
          !!savedCalendarId && !userCalendars.some((c: any) => c._id === savedCalendarId)
        );
      })
      .catch(() => {});
  }, []);

  const options: { text: string; value: string }[] = [
    { text: i18n.t("common:cal.source.personalCalendar"), value: "__personal" },
  ];
  if (canManageSchool) {
    options.push({ text: i18n.t("common:cal.source.schoolCalendar"), value: "__school" });
    for (const cal of userCalendars.filter((c) => c.scope === "school")) {
      options.push({ text: i18n.t("common:cal.form.schoolCal", { name: cal.name }), value: cal._id });
    }
  }
  for (const cal of userCalendars.filter((c) => c.scope === "personal")) {
    options.push({ text: cal.name, value: cal._id });
  }
  // 지운 「본인만 보기」 캘린더에 있던 일정: 다른 캘린더로 옮기기 전에는 본인만 본다
  if (isCalendarGone && savedCalendarId) {
    options.push({ text: i18n.t("common:cal.set.onlyMe"), value: savedCalendarId });
  }

  return { userCalendars, options };
};

export default useCalendarChoices;
