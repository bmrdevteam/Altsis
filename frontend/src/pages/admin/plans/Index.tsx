import i18n from "i18n";
import { useEffect, useState } from "react";
import { useAuth } from "contexts/authContext";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Loading from "components/loading/Loading";
import PlansTab, { PlanHint } from "pages/owner/academies/tab/Plans/Index";
import AISettings from "pages/owner/academies/tab/AISettings/Index";
import AlterAudit from "pages/owner/academies/tab/AlterAudit/Index";
import { TAcademy } from "types/academies";
import style from "style/pages/admin/schools.module.scss";

const AdminPlans = () => {
  const { currentUser } = useAuth();
  const { AcademyAPI } = useAPIv2();
  const [academyData, setAcademyData] = useState<TAcademy | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!currentUser?.academyId) return;
    let cancelled = false;
    (async () => {
      try {
        const { academy } = await AcademyAPI.RAcademy({
          query: { academyId: currentUser.academyId },
        });
        if (!cancelled) setAcademyData(academy);
      } catch (err) {
        if (!cancelled) ALERT_ERROR(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [currentUser?.academyId]);

  if (loading || !academyData) {
    return <Loading height={"calc(100vh - 55px)"} />;
  }

  const ctrlEnabled = !!(
    academyData.aiEnabled || academyData.plans?.ctrl?.enabled
  );

  return (
    <div className={style.section}>
      <div className={style.titleRow}>
        <div className={style.title}>{i18n.t("admin:plans.title")}</div>
        <PlanHint
          align="left"
          label={i18n.t("admin:plans.hintLabel")}
          text={
            i18n.t("admin:plans.hint")
          }
        />
      </div>
      <PlansTab
        academyData={academyData}
        setAcademyData={setAcademyData}
        readOnly
      />
      {ctrlEnabled && (
        <AISettings
          academyData={academyData}
          setAcademyData={setAcademyData}
          showModuleToggle={false}
        />
      )}
      {ctrlEnabled && (
        <AlterAudit
          academyId={academyData.academyId}
          isOwner={currentUser?.auth === "owner"}
        />
      )}
    </div>
  );
};

export default AdminPlans;
