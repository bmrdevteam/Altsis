import i18n from "i18n";
import Button from "components/button/Button";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

/**
 * 자료 드라이브(폴더·업로드) 스위치 (owner). 처음에는 꺼져 있다.
 * 끄면 화면만 사라지고 올린 자료는 남는다.
 */
const DriveSetting = ({ academyData, setAcademyData }: Props) => {
  const database = useDatabase();
  const on = academyData?.driveEnabled === true;

  const onToggle = async () => {
    if (!window.confirm(i18n.t(on ? "owner:drive.confirmOff" : "owner:drive.confirmOn"))) return;
    try {
      const { academy } = await database.U({
        location: `academies/${academyData.academyId}/drive`,
        data: { driveEnabled: !on },
      });
      alert(SUCCESS_MESSAGE);
      setAcademyData(academy);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <div>
      <h3 style={{ marginBottom: "12px" }}>{i18n.t("owner:drive.title")}</h3>
      <p style={{ color: "var(--accent-3)", marginBottom: "24px" }}>{i18n.t("owner:drive.desc")}</p>
      <div
        style={{
          padding: "16px",
          border: "1px solid var(--border-default-color)",
          borderRadius: "8px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div style={{ fontWeight: 500 }}>{i18n.t("owner:drive.current")}</div>
          <div style={{ marginTop: "4px", color: "var(--accent-3)" }}>{i18n.t(on ? "owner:drive.on" : "owner:drive.off")}</div>
        </div>
        <Button type="ghost" style={{ borderRadius: "4px", height: "32px" }} onClick={onToggle}>
          {i18n.t(on ? "owner:drive.turnOff" : "owner:drive.turnOn")}
        </Button>
      </div>
    </div>
  );
};

export default DriveSetting;
