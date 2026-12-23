/**
 * 학교 관리 — 알림: 학교 전체에 적용되는 알림 켜고 끄기.
 * 여기서 끄면 아무에게도 가지 않고, 켜면 각자의 설정(설정 > 알림)을 따른다.
 */
import i18n from "i18n";
import { useState } from "react";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import adminStyle from "style/pages/admin/schools.module.scss";
import { TSchool } from "types/schools";
import {
  isSchoolNotificationOn,
  SCHOOL_NOTIFICATION_SECTIONS,
  SchoolNotificationItem,
} from "utils/schoolNotifications";
import style from "./notifications.module.scss";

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
    <div className={style.grid}>
      {SCHOOL_NOTIFICATION_SECTIONS.filter(
        (section) => boardOn || !section.boardOnly,
      ).map((section) => (
        <section
          key={section.title}
          className={`${adminStyle.settingCard} ${style.card}`}
          aria-label={i18n.t("admin:schools.notif.aria", { title: section.title })}
        >
          <h3 className={style.title}>{section.title}</h3>
          {section.items.map((item) => (
            <div key={item.key} className={style.row}>
              <span>{item.label}</span>
              <ToggleSwitch
                ariaLabel={item.label}
                checked={isSchoolNotificationOn(schoolData, item)}
                onChange={(value) => handleToggle(item, value)}
              />
            </div>
          ))}
        </section>
      ))}
    </div>
  );
};

export default Notifications;
