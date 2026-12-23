import i18n from "i18n";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import adminStyle from "style/pages/admin/schools.module.scss";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { invalidateGoalsCache } from "pages/goals/goalsCache";
import { TSchool } from "types/schools";

type FeatureKey =
  | "chatEnabled"
  | "boardEnabled"
  | "aiEnabled"
  | "goalsEnabled"
  /** 학부모에게 수업 목록을 열지(School.parentAccess.courses) */
  | "parentCoursesEnabled";

type Props = {
  featureKey: FeatureKey;
  label: string;
  description: string;
  schoolData: TSchool;
  setSchoolData?: (data: TSchool) => void;
  children?: React.ReactNode;
};

const SchoolFeatureToggle = ({
  featureKey,
  label,
  description,
  schoolData,
  setSchoolData,
  children,
}: Props) => {
  const { SchoolAPI } = useAPIv2();
  const { currentSchool, patchCurrentSchool } = useAuth();
  const schoolEnabled =
    featureKey === "parentCoursesEnabled"
      ? schoolData.parentAccess?.courses !== false
      : schoolData[featureKey] !== false;

  const handleToggle = async (value: boolean) => {
    try {
      const { features } = await SchoolAPI.USchoolFeatureFlags({
        params: { _id: schoolData._id },
        data: { [featureKey]: value },
      });
      const nextFlags = {
        chatEnabled: features.chatEnabled,
        boardEnabled: features.boardEnabled,
        aiEnabled: features.aiEnabled,
        goalsEnabled: features.goalsEnabled,
        parentAccess: { courses: features.parentCoursesEnabled !== false },
      };
      setSchoolData?.({
        ...schoolData,
        ...nextFlags,
      });
      if (currentSchool?._id === schoolData._id) {
        patchCurrentSchool(nextFlags);
      }
      if (featureKey === "goalsEnabled") {
        invalidateGoalsCache();
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div style={{ marginTop: "24px" }}>
      <div
        className={adminStyle.settingCard}
        style={{
          padding: "16px",
          color: "var(--accent-1)",
          border: "1px solid var(--border-color)",
          borderRadius: "8px",
          backgroundColor: "var(--background-color-2)",
          marginBottom: "24px",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div style={{ fontSize: "14px", fontWeight: 600 }}>{label}</div>
            <div
              style={{
                fontSize: "12px",
                color: "var(--text-color-2)",
                marginTop: "4px",
              }}
            >
              {description}
            </div>
            <div
              style={{
                fontSize: "12px",
                color: schoolEnabled ? "var(--color-g4)" : "var(--accent-3)",
                marginTop: "4px",
              }}
            >
              {schoolEnabled ? i18n.t("admin:schools.feature.on") : i18n.t("admin:schools.feature.off")}
            </div>
          </div>
          <ToggleSwitch checked={schoolEnabled} onChange={handleToggle} />
        </div>
      </div>
      {schoolEnabled && children}
    </div>
  );
};

export default SchoolFeatureToggle;
