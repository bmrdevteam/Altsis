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
import Panel, { PanelButton, PanelRow } from "components/panel/Panel";
import useAPIv2 from "hooks/useAPIv2";
import { ALERT_ERROR } from "hooks/useAPIv2";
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

  const isActivated = !!props.academyData.isActivated;

  return (
    <Panel>
      <PanelRow
        label={i18n.t("owner:remove.title")}
        hint={i18n.t(isActivated ? "owner:remove.step1" : "owner:remove.step2")}
      >
        <PanelButton kind="danger" disabled={isActivated} onClick={onClickRemoveHandler}>
          {i18n.t("owner:action.delete")}
        </PanelButton>
      </PanelRow>
    </Panel>
  );
};

export default Academy;
