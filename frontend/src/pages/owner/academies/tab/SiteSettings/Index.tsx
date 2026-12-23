import i18n from "i18n";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const SiteSettings = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const shiftEnabled = props.academyData?.plans?.shift?.enabled !== false;
  const siteEnabled = !!props.academyData.sitePublishEnabled;
  const canToggle = shiftEnabled || siteEnabled;

  const onClickToggleSiteHandler = async () => {
    if (!canToggle) return;
    if (!window.confirm(siteEnabled ? i18n.t("owner:site.confirmOff") : i18n.t("owner:site.confirmOn"))) return;

    try {
      const { academy } = await AcademyAPI.UAcademySitePublishEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          sitePublishEnabled: !props.academyData.sitePublishEnabled,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          gap: "24px",
          flexDirection: "column",
        }}
      >
        <div>
          <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:site.title")}</h3>
          <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
            {i18n.t("owner:site.desc")}
          </p>
          {!shiftEnabled && (
            <p style={{ color: "var(--color-r4, #d9534f)", marginBottom: "16px" }}>
              {i18n.t("owner:site.needShift")}
            </p>
          )}

          <div
            style={{
              padding: "16px",
              border: "1px solid var(--border-color)",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontWeight: 500 }}>{i18n.t("owner:state.current")}</div>
              <div
                style={{
                  marginTop: "4px",
                  color: props.academyData.sitePublishEnabled
                    ? "var(--color-g4)"
                    : "var(--accent-3)",
                }}
              >
                {props.academyData.sitePublishEnabled
                  ? i18n.t("owner:state.activated")
                  : i18n.t("owner:state.deactivated")}
              </div>
            </div>

            <Button
              type="ghost"
              disabled={!canToggle}
              style={{
                borderRadius: "4px",
                height: "32px",
              }}
              onClick={onClickToggleSiteHandler}
            >
              {siteEnabled ? i18n.t("owner:site.turnOff") : i18n.t("owner:site.turnOn")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SiteSettings;
