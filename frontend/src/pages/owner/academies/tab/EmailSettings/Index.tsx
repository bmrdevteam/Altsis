/**
 * @file Academy Pid Page Tab Item - EmailSettings
 *
 * Owner는 아카데미에서 이메일 알림을 쓸 수 있는지만 켠다.
 * 기본 메일 서버는 플랫폼 설정에서, 자체 SMTP·메일 유형은 아카데미 admin이 설정한다.
 */
import i18n from "i18n";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const EmailSettings = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const emailEnabled = !!props.academyData.emailNotifyEnabled;

  const onClickToggleEmailHandler = async () => {
    if (!window.confirm(emailEnabled ? i18n.t("owner:email.confirmOff") : i18n.t("owner:email.confirmOn"))) return;

    try {
      const { academy } = await AcademyAPI.UAcademyEmailNotifyEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          emailNotifyEnabled: !props.academyData.emailNotifyEnabled,
        },
      });
      alert(i18n.t("owner:saved"));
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
          <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:email.title")}</h3>
          <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
            {i18n.t("owner:email.desc")}
          </p>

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
                  color: props.academyData.emailNotifyEnabled
                    ? "var(--color-g4)"
                    : "var(--accent-3)",
                }}
              >
                {props.academyData.emailNotifyEnabled
                  ? i18n.t("owner:email.allowed")
                  : i18n.t("owner:email.notAllowed")}
              </div>
            </div>

            <Button
              type="ghost"
              style={{
                borderRadius: "4px",
                height: "32px",
              }}
              onClick={onClickToggleEmailHandler}
            >
              {emailEnabled ? i18n.t("owner:email.turnOff") : i18n.t("owner:email.turnOn")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmailSettings;
