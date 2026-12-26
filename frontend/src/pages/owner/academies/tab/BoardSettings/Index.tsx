import i18n from "i18n";
import Button from "components/button/Button";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import DocumentViewerSetting from "./DocumentViewerSetting";
import DriveSetting from "./DriveSetting";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const BoardSettings = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const shiftEnabled = props.academyData?.plans?.shift?.enabled !== false;
  const boardEnabled = props.academyData.boardEnabled !== false;
  const canToggle = shiftEnabled || boardEnabled;

  const onClickToggleBoardHandler = async () => {
    if (!canToggle) return;
    if (!window.confirm(boardEnabled ? i18n.t("owner:board.confirmOff") : i18n.t("owner:board.confirmOn"))) return;

    try {
      const { academy } = await AcademyAPI.UAcademyBoardEnabled({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          boardEnabled: !props.academyData.boardEnabled,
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
          <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:board.title")}</h3>
          <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>
            {i18n.t("owner:board.desc")}
          </p>
          {!shiftEnabled && (
            <p style={{ color: "var(--color-r4, #d9534f)", marginBottom: "16px" }}>
              {i18n.t("owner:board.needShift")}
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
                  color: props.academyData.boardEnabled
                    ? "var(--color-g4)"
                    : "var(--accent-3)",
                }}
              >
                {props.academyData.boardEnabled ? i18n.t("owner:state.activated") : i18n.t("owner:state.deactivated")}
              </div>
            </div>

            <Button
              type="ghost"
              disabled={!canToggle}
              style={{
                borderRadius: "4px",
                height: "32px",
              }}
              onClick={onClickToggleBoardHandler}
            >
              {boardEnabled ? i18n.t("owner:board.turnOff") : i18n.t("owner:board.turnOn")}
            </Button>
          </div>
        </div>
        <DriveSetting
          academyData={props.academyData}
          setAcademyData={props.setAcademyData}
        />
        <DocumentViewerSetting
          academyData={props.academyData}
          setAcademyData={props.setAcademyData}
        />
      </div>
    </div>
  );
};

export default BoardSettings;
