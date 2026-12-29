/** 꺼 둔 학교의 외부 공유를 공유 창에서 켠다. 관리 화면의 「켜고 끄기」와 같은 값이다. */
import { useState } from "react";
import i18n from "i18n";
import ToggleSwitch from "components/toggleSwitch/ToggleSwitch";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import frame from "pages/boards/postMode/postMode.module.scss";

const SchoolSwitch = () => {
  const { currentSchool, patchCurrentSchool } = useAuth();
  const { SchoolAPI } = useAPIv2();
  const [busy, setBusy] = useState(false);
  const label = i18n.t("boards:shareOut.useAt", { school: currentSchool.schoolName });

  const turnOn = async (shareEnabled: boolean) => {
    setBusy(true);
    try {
      const { features } = await SchoolAPI.USchoolFeatureFlags({ params: { _id: currentSchool._id }, data: { shareEnabled } });
      patchCurrentSchool({ shareEnabled: features.shareEnabled === true });
    } catch (error) {
      ALERT_ERROR(error);
      setBusy(false);
    }
  };

  return (
    <div className={frame.linkRow}>
      <span>{label}</span>
      <ToggleSwitch large checked={false} disabled={busy} ariaLabel={label} onChange={turnOn} />
    </div>
  );
};

export default SchoolSwitch;
