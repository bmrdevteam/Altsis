import i18n from "i18n";
import { TabItem } from "components/tab/tabItems";
import Popup from "components/popup/Popup";
import Tab from "components/tab/Tab";

import EnrolledCourseTab from "./tab/EnrolledCourseTab";
import MentoringCourseTab from "./tab/MentoringCourseTab";
import CalendarTab from "./tab/CalendarTab";
import { useState } from "react";
import { useAuth } from "contexts/authContext";

type CalendarSettings = {
  visibleDays: number[];
  referenceTime: string | null;
  categoryColors: Record<string, string>;
};

type Props = {
  setPopupActive: any;
  onVisibilityChange?: () => void;
  onSettingsChange?: (settings: CalendarSettings) => void;
  calendarSettings?: CalendarSettings;
  userId?: string;
};

const Index = (props: Props) => {
  const { currentRegistration } = useAuth();
  const [isReloadRequired, setIsReloadRequired] = useState<boolean>(false);

  const isViewingOther = !!props.userId;
  const courseItems: TabItem[] = [];

  if (currentRegistration?._id) {
    if (currentRegistration?.role === "teacher" || isViewingOther) {
      courseItems.push({
        key: "tabMentoring",
        label: i18n.t("common:cal.set.tabMentoring"),
        element: (
        <MentoringCourseTab setIsReloadRequired={setIsReloadRequired} userId={props.userId} />
        ),
      });
      courseItems.push({
        key: "tabEnrollStatus",
        label: i18n.t("common:cal.set.tabEnrollStatus"),
        element: (
        <EnrolledCourseTab setIsReloadRequired={setIsReloadRequired} userId={props.userId} />
        ),
      });
    } else {
      courseItems.push({
        key: "tabEnrolled",
        label: i18n.t("common:cal.set.tabEnrolled"),
        element: (
        <EnrolledCourseTab setIsReloadRequired={setIsReloadRequired} userId={props.userId} />
        ),
      });
    }
  }

  return (
    <Popup
      setState={() => {
        if (isReloadRequired) {
          window.location.reload();
        }
        props.setPopupActive(false);
      }}
      style={{
        display: "flex",
        flexDirection: "column",
        width: "520px",
        maxWidth: "100%",
      }}
      closeBtn
      title={i18n.t("common:cal.set.title")}
      contentScroll
      steady
    >
      <Tab
        dontUsePaths
        items={[
          {
            key: "calendar",
            label: i18n.t("common:cal.set.tabCalendar"),
            element: (
            <CalendarTab
              onVisibilityChange={props.onVisibilityChange}
              onSettingsChange={props.onSettingsChange}
              calendarSettings={props.calendarSettings}
              isViewingOther={isViewingOther}
              userId={props.userId}
            />
            ),
          },
          ...courseItems,
        ]}
        align={"flex-start"}
      />
    </Popup>
  );
};

export default Index;
