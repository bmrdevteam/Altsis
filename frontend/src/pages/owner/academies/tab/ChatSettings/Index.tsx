/**
 * @file Academy Pid Page Tab Item - ChatSettings
 *
 * @author
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */
import i18n from "i18n";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const ChatSettings = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const shiftEnabled = props.academyData?.plans?.shift?.enabled !== false;
  const chatEnabled = !!props.academyData.chatEnabled;
  const canToggle = shiftEnabled || chatEnabled;

  const onClickToggleChatHandler = async () => {
    if (!canToggle) return;
    if (!window.confirm(chatEnabled ? i18n.t("owner:chat.confirmOff") : i18n.t("owner:chat.confirmOn"))) return;

    try {
      const { academy } = await AcademyAPI.UAcademyChatEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          chatEnabled: !props.academyData.chatEnabled,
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
          <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:chat.title")}</h3>
          <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
            {i18n.t("owner:chat.desc")}
          </p>
          {!shiftEnabled && (
            <p style={{ color: "var(--color-r4, #d9534f)", marginBottom: "16px" }}>
              {i18n.t("owner:chat.needShift")}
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
                  color: props.academyData.chatEnabled
                    ? "var(--color-g4)"
                    : "var(--accent-3)",
                }}
              >
                {props.academyData.chatEnabled ? i18n.t("owner:state.activated") : i18n.t("owner:state.deactivated")}
              </div>
            </div>

            <Button
              type="ghost"
              disabled={!canToggle}
              style={{
                borderRadius: "4px",
                height: "32px",
              }}
              onClick={onClickToggleChatHandler}
            >
              {chatEnabled ? i18n.t("owner:chat.turnOff") : i18n.t("owner:chat.turnOn")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChatSettings;
