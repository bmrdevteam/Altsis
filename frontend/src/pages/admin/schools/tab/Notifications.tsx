/**
 * 학교 관리 — 알림: 학교 전체에 적용되는 알림 켜고 끄기.
 * 여기서 끄면 아무에게도 가지 않고, 켜면 각자의 설정(설정 > 알림)을 따른다.
 */
import { useState } from "react";
import Panel, { SwitchRow } from "components/panel/Panel";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { TSchool } from "types/schools";
import {
  isSchoolNotificationOn,
  SCHOOL_NOTIFICATION_SECTIONS,
  SchoolNotificationItem,
} from "utils/schoolNotifications";

type Props = {
  schoolData: TSchool;
  setSchoolData: React.Dispatch<React.SetStateAction<TSchool | undefined>>;
};

const Notifications = ({ schoolData, setSchoolData }: Props) => {
  const { SchoolAPI } = useAPIv2();
  const { currentSchool, patchCurrentSchool } = useAuth();
  const [saving, setSaving] = useState(false);

  const boardOn =
    schoolData.academyFeatures?.boardEnabled !== false &&
    schoolData.boardEnabled !== false;

  const handleToggle = async (item: SchoolNotificationItem, value: boolean) => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await SchoolAPI.USchoolNotificationEvents({
        params: { _id: schoolData._id },
        data: { [item.group]: { [item.key]: value } },
      });
      setSchoolData((prev) => (prev ? { ...prev, ...saved } : prev));
      if (currentSchool?._id === schoolData._id) patchCurrentSchool(saved);
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {SCHOOL_NOTIFICATION_SECTIONS.filter(
        (section) => boardOn || !section.boardOnly,
      ).map((section) => (
        <Panel key={section.title} title={section.title}>
          {section.items.map((item) => (
            <SwitchRow
              key={item.key}
              label={item.label}
              checked={isSchoolNotificationOn(schoolData, item)}
              onChange={(value) => handleToggle(item, value)}
            />
          ))}
        </Panel>
      ))}
    </>
  );
};

export default Notifications;
