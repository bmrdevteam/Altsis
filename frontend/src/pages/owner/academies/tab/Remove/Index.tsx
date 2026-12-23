/**
 * @file Academy Pid Page Tab Item - Remove
 *
 * @author jessie129j <jessie129j@gmail.com>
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
import useAPIv2 from "hooks/useAPIv2";
import { ALERT_ERROR } from "hooks/useAPIv2";
import Callout from "components/callout/Callout";
import { useAppNavigate } from "hooks/useAppNavigate";

type Props = {
  academyData: any;
};

const Academy = (props: Props) => {
  const { AcademyAPI } = useAPIv2();
  const navigate = useAppNavigate();

  const onClickRemoveHandler = async () => {
    if (
      !window.confirm(
        i18n.t("owner:remove.confirm")
      )
    )
      return;
    try {
      await AcademyAPI.DAcademy({
        params: {
          academyId: props.academyData.academyId,
        },
      });
      alert(SUCCESS_MESSAGE);
      navigate("/owner/academies", { replace: true });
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
        <Callout
          type={"warning"}
          showIcon
          title={i18n.t("owner:remove.title")}
          child={
            <ul>
              <li>
                {i18n.t("owner:remove.step1")}
              </li>
              <li>
                {i18n.t("owner:remove.step2")}
              </li>
            </ul>
          }
        />
        {!props.academyData.isActivated && (
          <Button
            type={"solid"}
            style={{
              borderRadius: "4px",
              height: "32px",
              color: "white",
              backgroundColor: "red",
            }}
            onClick={onClickRemoveHandler}
          >
            {i18n.t("owner:action.delete")}
          </Button>
        )}
      </div>
    </div>
  );
};

export default Academy;
